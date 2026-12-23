import { supabase, isSupabaseConfigured, extractEventWhatsAppLink } from "@/lib/supabase";
import {
  saveAssignedCredential,
  findAssignedCredential,
  getMembershipOpenStatus,
  normalizeEmail as credNormalizeEmail,
} from "@/lib/credentialsService";
import {
  PUBLIC_RELEASE_QUESTION_ID,
  extractPublicReleaseConfig,
  mergePublicReleaseIntoQuestions,
  type PublicReleaseConfig,
} from "./publicRelease";
import type {
  Profile,
  ExecomMember,
  EventItem,
  ProjectItem,
  GalleryItem,
  AnnouncementItem,
  ActivityLogItem,
  UserRoleRecord,
  SiteSettings,
  AdminRole,
  ExecomApplication,
  ExecomApplicationStatus,
  MemberApplication,
  MemberApplicationStatus,
  RegistrationMode,
  RegistrationQuestion,
  EventRegistration,
} from "@/types";

// ----------------------------------------------------------------------------
// 1. ACTIVITY LOGGING
// ----------------------------------------------------------------------------
export async function logActivity(
  action: string,
  entityType: string,
  entityId?: string | null,
  details?: Record<string, any>
): Promise<void> {
  if (!isSupabaseConfigured) return;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const actorId = sessionData?.session?.user?.id || null;

    await supabase.from("activity_logs").insert([
      {
        actor_id: actorId,
        action,
        entity_type: entityType,
        entity_id: entityId || null,
        details: details || {},
      },
    ]);
  } catch (err) {
    // Fail silently so logging never blocks main transactions if table not yet created
    console.warn("[ActivityLog] Non-critical log failure:", err);
  }
}

export async function getActivityLogs(limit = 10): Promise<ActivityLogItem[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const { data, error } = await supabase
      .from("activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      console.warn("Could not fetch activity_logs", error.message);
      return [];
    }
    return (data as ActivityLogItem[]) || [];
  } catch {
    return [];
  }
}

// ----------------------------------------------------------------------------
// 2. DASHBOARD OVERVIEW STATISTICS
// ----------------------------------------------------------------------------
export interface DashboardStats {
  totalMembers: number;
  activeExecom: number;
  totalEvents: number;
  upcomingEvents: number;
  totalProjects: number;
  galleryImages: number;
  totalAnnouncements: number;
  pendingExecomApps?: number;
  pendingMemberApps?: number;
  eventsByStatus: { status: string; count: number }[];
  membersByDept: { department: string; count: number }[];
}

export async function getAdminOverviewStats(): Promise<DashboardStats> {
  const fallbackStats: DashboardStats = {
    totalMembers: 0,
    activeExecom: 0,
    totalEvents: 0,
    upcomingEvents: 0,
    totalProjects: 0,
    galleryImages: 0,
    totalAnnouncements: 0,
    pendingExecomApps: 0,
    eventsByStatus: [],
    membersByDept: [],
  };

  if (!isSupabaseConfigured) return fallbackStats;

  try {
    const [
      membersRes,
      execomRes,
      eventsRes,
      projectsRes,
      galleryRes,
      announcementsRes,
      appsRes,
      memberAppsRes,
    ] = await Promise.all([
      supabase.from("profiles").select("id, department", { count: "exact" }),
      supabase.from("execom_members").select("id", { count: "exact" }).eq("is_active", true),
      supabase.from("events").select("id, publication_status, registration_status", { count: "exact" }),
      supabase.from("projects").select("id", { count: "exact" }),
      supabase.from("gallery").select("id", { count: "exact" }),
      supabase.from("announcements").select("id", { count: "exact" }),
      supabase.from("execom_applications").select("id", { count: "exact" }).eq("status", "pending"),
      supabase.from("member_applications").select("id", { count: "exact" }).eq("status", "pending"),
    ]);

    const totalMembers = membersRes.count || 0;
    const activeExecom = execomRes.count || 0;
    const totalEvents = eventsRes.count || 0;
    const totalProjects = projectsRes.count || 0;
    const galleryImages = galleryRes.count || 0;
    const totalAnnouncements = announcementsRes.count || 0;
    const pendingExecomApps = appsRes.count || 0;
    const pendingMemberApps = memberAppsRes.count || 0;

    // Upcoming events count
    const eventsData = eventsRes.data || [];
    const upcomingEvents = eventsData.filter(
      (e) => e.registration_status === "upcoming" || e.registration_status === "open"
    ).length;

    // Events by Status breakdown
    const statusMap: Record<string, number> = {};
    eventsData.forEach((e) => {
      const s = e.publication_status || "draft";
      statusMap[s] = (statusMap[s] || 0) + 1;
    });
    const eventsByStatus = Object.entries(statusMap).map(([status, count]) => ({
      status,
      count,
    }));

    // Members by Dept breakdown
    const deptMap: Record<string, number> = {};
    (membersRes.data || []).forEach((m) => {
      const d = m.department || "Other / Unspecified";
      deptMap[d] = (deptMap[d] || 0) + 1;
    });
    const membersByDept = Object.entries(deptMap).map(([department, count]) => ({
      department,
      count,
    }));

    return {
      totalMembers,
      activeExecom,
      totalEvents,
      upcomingEvents,
      totalProjects,
      galleryImages,
      totalAnnouncements,
      pendingExecomApps,
      pendingMemberApps,
      eventsByStatus,
      membersByDept,
    };
  } catch (err) {
    console.error("Error fetching overview stats:", err);
    return fallbackStats;
  }
}

// ----------------------------------------------------------------------------
// 3. MEMBERS MANAGEMENT
// ----------------------------------------------------------------------------
export interface GetMembersParams {
  search?: string;
  department?: string;
  semester?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export async function getMembersList(params: GetMembersParams = {}): Promise<{
  members: Profile[];
  total: number;
}> {
  if (!isSupabaseConfigured) return { members: [], total: 0 };

  const {
    search = "",
    department = "all",
    semester = "all",
    status = "all",
    page = 1,
    pageSize = 15,
  } = params;

  try {
    let query = supabase.from("profiles").select("*", { count: "exact" });

    if (search.trim()) {
      const q = search.trim();
      query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,student_id.ilike.%${q}%`);
    }

    if (department !== "all") {
      query = query.eq("department", department);
    }

    if (semester !== "all") {
      query = query.eq("semester", semester);
    }

    if (status !== "all") {
      query = query.eq("membership_status", status);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.order("created_at", { ascending: false }).range(from, to);

    const { data, count, error } = await query;
    if (error) throw error;

    return {
      members: (data as Profile[]) || [],
      total: count || 0,
    };
  } catch (err: any) {
    console.error("Error fetching members:", err.message);
    return { members: [], total: 0 };
  }
}

export async function createMember(member: Partial<Profile>): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .insert([
      {
        id: member.id || crypto.randomUUID(),
        full_name: member.full_name,
        email: member.email,
        student_id: member.student_id,
        department: member.department,
        semester: member.semester,
        bio: member.bio,
        github_url: member.github_url,
        linkedin_url: member.linkedin_url,
        avatar_url: member.avatar_url,
        membership_status: member.membership_status || "active",
      },
    ])
    .select()
    .single();

  if (error) throw error;
  await logActivity("Created Member", "profile", data.id, { email: data.email });
  return data;
}

export async function updateMember(id: string, updates: Partial<Profile>): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: updates.full_name,
      email: updates.email,
      student_id: updates.student_id,
      department: updates.department,
      semester: updates.semester,
      bio: updates.bio,
      github_url: updates.github_url,
      linkedin_url: updates.linkedin_url,
      avatar_url: updates.avatar_url,
      membership_status: updates.membership_status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  await logActivity("Updated Member", "profile", id, { name: data.full_name });
  return data;
}

export async function deleteMember(id: string): Promise<void> {
  if (!isSupabaseConfigured) return;

  try {
    // 1. Try server-side RPC to remove profile, roles, and auth records safely
    const { error: rpcErr } = await supabase.rpc("delete_member_completely", {
      p_profile_id: id,
    });
    if (!rpcErr) {
      await logActivity("Deleted Member", "profile", id);
      return;
    }
  } catch (e) {
    console.warn("delete_member_completely RPC fallback to direct delete:", e);
  }

  // 2. Direct fallback delete from profiles
  const { error } = await supabase.from("profiles").delete().eq("id", id);
  if (error) throw error;
  await logActivity("Deleted Member", "profile", id);
}

export async function cleanupDuplicateMembers(): Promise<{ deleted: number }> {
  if (!isSupabaseConfigured) return { deleted: 0 };

  try {
    const { data, error } = await supabase.rpc("cleanup_duplicate_members");
    if (!error && data !== null && data !== undefined) {
      await logActivity("Cleaned Duplicate Members", "profile", "system");
      return { deleted: typeof data === "number" ? data : 1 };
    }
  } catch (e) {
    console.warn("cleanup_duplicate_members RPC fallback to client query:", e);
  }

  // Fallback client-side delete
  const targetEmails = [
    "abiya@fossceprn.com",
    "hackceprn@gmail.com",
    "amal@fossceprn",
    "amaldev@fossceprn",
  ];

  const { count, error } = await supabase
    .from("profiles")
    .delete({ count: "exact" })
    .in("email", targetEmails);

  if (error) {
    console.warn("Client fallback delete notice:", error);
  }

  return { deleted: count || 0 };
}

// ----------------------------------------------------------------------------
// 4. EXECOM MANAGEMENT
// ----------------------------------------------------------------------------
export async function getAllExecomAdmin(): Promise<ExecomMember[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const { data, error } = await supabase
      .from("execom_members")
      .select("*")
      .order("display_order", { ascending: true });

    if (error) {
      console.warn("Could not fetch execom_members table:", error?.message);
      return [];
    }
    if (!data || data.length === 0) return [];

    const userIds = data.map((m) => m.user_id).filter(Boolean);
    const roleMap = new Map<string, AdminRole>();

    if (userIds.length > 0) {
      try {
        const { data: roles } = await supabase
          .from("user_roles")
          .select("user_id, role")
          .in("user_id", userIds);

        if (roles) {
          roles.forEach((r) => roleMap.set(r.user_id, r.role as AdminRole));
        }
      } catch {
        // Ignore if user_roles not readable
      }
    }

    return (data as ExecomMember[]).map((m) => {
      const assigned =
        (m.email ? findAssignedCredential(m.email) : undefined) ||
        findAssignedCredential(m.full_name) ||
        (m.id ? findAssignedCredential(m.id) : undefined);

      const isFaculty =
        (m as any).role === "faculty" ||
        (m.designation && (
          m.designation.toLowerCase().includes("faculty") ||
          m.designation.toLowerCase().includes("staff advisor")
        ));

      // Prioritize live user_roles table, then execom_members.role from DB, then localStorage, then designation fallback
      const dbUserRole = m.user_id ? roleMap.get(m.user_id) : undefined;
      const finalRole: AdminRole =
        dbUserRole ||
        (m as any).role ||
        assigned?.role ||
        (isFaculty ? "faculty" : "editor");

      return {
        ...m,
        user_id: m.user_id || (assigned?.password ? m.id : null),
        role: finalRole,
      };
    });
  } catch (err) {
    console.warn("Exception fetching execom members:", err);
    return [];
  }
}

export async function createExecomMember(member: Partial<ExecomMember>): Promise<ExecomMember> {
  const { login_password: newPassword, role: memberRole, ...standardFields } = member;

  const isFaculty =
    memberRole === "faculty" ||
    standardFields.designation?.toLowerCase().includes("faculty") ||
    standardFields.designation?.toLowerCase().includes("staff advisor");

  const determinedRole: AdminRole = isFaculty ? "faculty" : (memberRole || "editor");
  const finalPassword =
    newPassword ||
    `Foss@${Math.random().toString(36).substring(2, 8)}${Math.floor(100 + Math.random() * 900)}`;

  const insertPayload: any = {
    full_name: standardFields.full_name,
    designation: standardFields.designation,
    department: standardFields.department,
    semester: standardFields.semester,
    email: standardFields.email || null,
    photo_url: standardFields.photo_url || null,
    github_url: standardFields.github_url || null,
    linkedin_url: standardFields.linkedin_url || null,
    display_order: standardFields.display_order ?? 0,
    is_active: standardFields.is_active ?? true,
    role: determinedRole,
    login_password: finalPassword,
  };

  if (standardFields.phone_number !== undefined) {
    insertPayload.phone_number = standardFields.phone_number;
  }

  let data: any;
  let error: any;

  try {
    const res = await supabase
      .from("execom_members")
      .insert([insertPayload])
      .select()
      .single();
    data = res.data;
    error = res.error;
  } catch (err: any) {
    error = err;
  }

  // Retry without phone_number, role or login_password if columns not cached in PostgREST yet
  if (
    error &&
    error.message &&
    (error.message.includes("phone_number") ||
      error.message.includes("role") ||
      error.message.includes("login_password"))
  ) {
    if (error.message.includes("phone_number")) delete insertPayload.phone_number;
    if (error.message.includes("role")) delete insertPayload.role;
    if (error.message.includes("login_password")) delete insertPayload.login_password;
    const retryRes = await supabase
      .from("execom_members")
      .insert([insertPayload])
      .select()
      .single();
    data = retryRes.data;
    error = retryRes.error;
  }

  if (error) throw error;

  const activeEmail = data?.email || standardFields.email;
  if (data?.id && activeEmail) {
    try {
      await provisionExecomCredentials({
        execomId: data.id,
        fullName: data.full_name,
        email: activeEmail,
        password: finalPassword,
        role: determinedRole,
      });
    } catch (e) {
      console.warn("Notice syncing credentials to auth:", e);
    }
  }

  await logActivity("Created Execom Member", "execom_member", data.id, {
    name: data.full_name,
    role: data.designation,
  });
  return { ...data, role: determinedRole, login_password: finalPassword };
}

export async function updateExecomMember(
  id: string,
  updates: Partial<ExecomMember>
): Promise<ExecomMember> {
  const { login_password: newPassword, role: memberRole, ...standardUpdates } = updates;

  // Respect explicitly provided memberRole, otherwise fallback to designation
  const determinedRole: AdminRole =
    memberRole ||
    (standardUpdates.designation?.toLowerCase().includes("faculty") ||
    standardUpdates.designation?.toLowerCase().includes("staff advisor")
      ? "faculty"
      : "editor");

  const updatePayload: any = {
    ...standardUpdates,
    role: determinedRole,
  };

  if (newPassword) {
    updatePayload.login_password = newPassword;
  }

  let data: any;
  let error: any;

  try {
    const res = await supabase
      .from("execom_members")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();
    data = res.data;
    error = res.error;
  } catch (err: any) {
    error = err;
  }

  // Retry without phone_number, role or login_password if columns not cached in PostgREST yet
  if (
    error &&
    error.message &&
    (error.message.includes("phone_number") ||
      error.message.includes("role") ||
      error.message.includes("login_password"))
  ) {
    const cleanUpdates = { ...updatePayload };
    if (error.message.includes("phone_number")) delete cleanUpdates.phone_number;
    if (error.message.includes("role")) delete cleanUpdates.role;
    if (error.message.includes("login_password")) delete cleanUpdates.login_password;
    const retryRes = await supabase
      .from("execom_members")
      .update(cleanUpdates)
      .eq("id", id)
      .select()
      .single();
    data = retryRes.data;
    error = retryRes.error;
  }

  if (error) throw error;

  const activeEmail = standardUpdates.email || data?.email;
  const activeUserId = data?.user_id;

  // 1. Sync role directly to user_roles table if user_id is present
  if (activeUserId) {
    try {
      await supabase
        .from("user_roles")
        .upsert([{ user_id: activeUserId, role: determinedRole }], { onConflict: "user_id,role" });
      await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", activeUserId)
        .neq("role", determinedRole);
    } catch (e) {
      console.warn("Could not sync user_roles in updateExecomMember:", e);
    }
  }

  // 2. Sync assigned credentials in localStorage
  if (activeEmail) {
    try {
      saveAssignedCredential({
        execomId: id,
        fullName: data?.full_name || standardUpdates.full_name || "Coordinator",
        email: activeEmail,
        password: newPassword || data?.login_password || "Foss@2026",
        role: determinedRole,
      });
    } catch (e) {
      console.warn("Could not sync assigned credentials in localStorage:", e);
    }
  }

  // 3. If password provided, sync live auth credentials
  if (data?.id && activeEmail && newPassword) {
    try {
      await provisionExecomCredentials({
        execomId: data.id,
        fullName: data.full_name,
        email: activeEmail,
        password: newPassword,
        role: determinedRole,
      });
    } catch (e) {
      console.warn("Notice syncing credentials to auth:", e);
    }
  }

  await logActivity("Updated Execom Member", "execom_member", id, {
    updates: Object.keys(standardUpdates),
    role: determinedRole,
  });
  return { ...data, role: determinedRole, login_password: newPassword || data?.login_password };
}

export async function uploadOwnExecomProfilePhoto(file: File): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error("Profile photo upload requires a database connection.");
  }
  if (file.type !== "image/jpeg" || file.size > 100 * 1024) {
    throw new Error("Profile photos must be compressed JPEG images under 100 KB.");
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) {
    throw new Error("Sign in again before uploading a profile photo.");
  }

  const filePath = `${userData.user.id}/profile.jpg`;
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(filePath, file, {
      cacheControl: "0",
      contentType: "image/jpeg",
      upsert: true,
    });
  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
  if (!data.publicUrl) {
    throw new Error("Could not retrieve the uploaded profile photo.");
  }
  return `${data.publicUrl}?v=${Date.now()}`;
}

export async function updateOwnExecomProfile(profile: {
  full_name: string;
  department: string;
  semester: string;
  phone_number: string;
  github_url: string;
  linkedin_url: string;
  photo_url: string | null;
}): Promise<ExecomMember> {
  if (!isSupabaseConfigured) {
    throw new Error("Profile updates require a database connection.");
  }

  const { data, error } = await supabase.rpc("update_my_execom_profile", {
    p_full_name: profile.full_name.trim(),
    p_department: profile.department.trim(),
    p_semester: profile.semester.trim() || null,
    p_phone_number: profile.phone_number.trim() || null,
    p_github_url: profile.github_url.trim() || null,
    p_linkedin_url: profile.linkedin_url.trim() || null,
    p_photo_url: profile.photo_url,
  });
  if (error) throw error;

  const member = (Array.isArray(data) ? data[0] : data) as ExecomMember | null;
  if (!member) {
    throw new Error("Your ExeCom profile could not be found.");
  }
  return member;
}

export async function deleteExecomMember(id: string): Promise<void> {
  const { error } = await supabase.from("execom_members").delete().eq("id", id);
  if (error) throw error;
  await logActivity("Deleted Execom Member", "execom_member", id);
}

export async function reorderExecomMembers(
  items: { id: string; display_order: number }[]
): Promise<void> {
  for (const item of items) {
    await supabase
      .from("execom_members")
      .update({ display_order: item.display_order })
      .eq("id", item.id);
  }
  await logActivity("Reordered ExeCom Team", "execom_members");
}

// ----------------------------------------------------------------------------
// 5. EVENT MANAGEMENT (Dual-layer Supabase + Cache Fallback)
// ----------------------------------------------------------------------------
const EVENTS_STORAGE_KEY = "foss_events_cache_v2";
const LEGACY_DEFAULT_EVENT_IDS = new Set([
  "e1000000-0000-0000-0000-000000000001",
  "e1000000-0000-0000-0000-000000000002",
]);

export function getStoredEvents(): EventItem[] {
  try {
    const raw = localStorage.getItem(EVENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const events = parsed.filter(
          (event): event is EventItem =>
            event && typeof event.id === "string" && !LEGACY_DEFAULT_EVENT_IDS.has(event.id)
        );
        if (events.length !== parsed.length) {
          saveStoredEvents(events);
        }
        return events;
      }
    }
  } catch (e) {
    console.warn("Could not read local events cache", e);
  }
  return [];
}

export function saveStoredEvents(events: EventItem[]): void {
  try {
    localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(events));
  } catch (e) {
    console.warn("Could not save local events cache", e);
  }
}

export async function getAllEventsAdmin(search = "", status = "all"): Promise<EventItem[]> {
  let list: EventItem[] = [];

  if (isSupabaseConfigured) {
    try {
      let query = supabase.from("events").select("*");

      if (search.trim()) {
        query = query.or(`title.ilike.%${search.trim()}%,venue.ilike.%${search.trim()}%`);
      }

      if (status !== "all") {
        query = query.eq("publication_status", status);
      }

      const { data, error } = await query.order("start_date", { ascending: false });
      if (!error && data) {
        list = data as EventItem[];
        // Merge with local events if any are unsynced
        const cached = getStoredEvents();
        const existingIds = new Set(list.map((e) => e.id));
        const unsynced = cached.filter((c) => !existingIds.has(c.id));
        if (unsynced.length > 0) {
          list = [...unsynced, ...list];
        }
        saveStoredEvents(list);
      } else {
        console.warn("Could not fetch events from Supabase, using cache:", error?.message);
        list = getStoredEvents();
      }
    } catch (err) {
      console.warn("Exception fetching events, using cache:", err);
      list = getStoredEvents();
    }
  } else {
    list = getStoredEvents();
  }

  if (search.trim()) {
    const s = search.toLowerCase().trim();
    list = list.filter(
      (e) =>
        (e.title && e.title.toLowerCase().includes(s)) ||
        (e.venue && e.venue.toLowerCase().includes(s)) ||
        (e.description && e.description.toLowerCase().includes(s))
    );
  }

  if (status !== "all") {
    list = list.filter((e) => e.publication_status === status);
  }

  return list.map((e) => ({
    ...e,
    whatsapp_group_link: extractEventWhatsAppLink(e),
  }));
}

export { extractEventWhatsAppLink };

function sanitizeEventPayload(payload: Partial<EventItem>): Record<string, any> {
  const allowedCols = [
    "title",
    "slug",
    "description",
    "cover_image",
    "venue",
    "start_date",
    "end_date",
    "registration_status",
    "publication_status",
    "registration_mode",
    "gform_url",
    "registration_questions",
    "payment_enabled",
    "registration_fee",
    "payment_upi_id",
    "payment_qr_url",
    "created_by",
    "created_by_id",
    "approved_by",
    "approved_at",
    "coordinator_name",
    "coordinator_phone",
    "coordinator1_name",
    "coordinator1_id",
    "coordinator1_phone",
    "coordinator2_name",
    "coordinator2_id",
    "coordinator2_phone",
    "volunteer1_name",
    "volunteer1_id",
    "volunteer1_phone",
    "volunteer2_name",
    "volunteer2_id",
    "volunteer2_phone",
    "certificate_template_url",
    "certificate_drive_link",
    "certificate_enabled",
  ];

  const sanitized: Record<string, any> = {};
  for (const col of allowedCols) {
    if ((payload as any)[col] !== undefined) {
      sanitized[col] = (payload as any)[col];
    }
  }

  // Persist whatsapp_group_link reliably into registration_questions and description
  const wa = payload.whatsapp_group_link !== undefined ? payload.whatsapp_group_link : extractEventWhatsAppLink(payload);
  if (wa !== undefined && wa !== null) {
    const waClean = (wa || "").trim();
    let questions = Array.isArray(sanitized.registration_questions)
      ? [...sanitized.registration_questions]
      : Array.isArray(payload.registration_questions)
      ? [...payload.registration_questions]
      : [];
    questions = questions.filter((q: any) => q && q.id !== "__whatsapp_link__");
    if (waClean) {
      questions.push({
        id: "__whatsapp_link__",
        question: waClean,
        type: "text",
        required: false,
      });
    }
    sanitized.registration_questions = questions;

    if (sanitized.description !== undefined) {
      const cleanDesc = (sanitized.description || "").replace(/\n?<!--whatsapp:.*?-->/g, "").trim();
      sanitized.description = waClean ? `${cleanDesc}\n<!--whatsapp:${waClean}-->` : cleanDesc;
    }
  }

  return sanitized;
}

export async function createEventAdmin(event: Partial<EventItem>): Promise<EventItem> {
  const slug =
    event.slug ||
    (event.title || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

  const newEvent: EventItem = {
    id: (event as any).id || crypto.randomUUID(),
    title: event.title || "Untitled Event",
    slug: slug || `event-${Date.now()}`,
    description: event.description || "",
    cover_image: event.cover_image || "",
    venue: event.venue || "",
    start_date: event.start_date || new Date().toISOString(),
    end_date: event.end_date || new Date().toISOString(),
    registration_status: event.registration_status || "upcoming",
    publication_status: event.publication_status || "published",
    registration_mode: event.registration_mode || "onsite",
    gform_url: event.gform_url || null,
    registration_questions: event.registration_questions || [],
    payment_enabled: event.payment_enabled || false,
    registration_fee: event.registration_fee || null,
    payment_upi_id: event.payment_upi_id || null,
    payment_qr_url: event.payment_qr_url || null,
    created_by: event.created_by || null,
    created_by_id: event.created_by_id || null,
    approved_by: event.approved_by || null,
    approved_at: event.approved_at || null,
    coordinator_name: event.coordinator_name || null,
    coordinator_phone: event.coordinator_phone || null,
    coordinator1_name: event.coordinator1_name || null,
    coordinator1_id: event.coordinator1_id || null,
    coordinator1_phone: event.coordinator1_phone || null,
    coordinator2_name: event.coordinator2_name || null,
    coordinator2_id: event.coordinator2_id || null,
    coordinator2_phone: event.coordinator2_phone || null,
    volunteer1_name: event.volunteer1_name || null,
    volunteer2_name: event.volunteer2_name || null,
    created_at: new Date().toISOString(),
  };

  let savedEvent = newEvent;

  if (isSupabaseConfigured) {
    const insertPayload = sanitizeEventPayload(newEvent);
    const { data, error } = await supabase
      .from("events")
      .insert([insertPayload])
      .select()
      .single();

    if (error) {
      throw new Error(`Event was not saved to Supabase: ${error.message}`);
    }
    if (!data) {
      throw new Error("Supabase did not return the newly saved event. Please try again.");
    }

    savedEvent = data as EventItem;
  }

  // Update local cache
  const cached = getStoredEvents();
  const updatedList = [savedEvent, ...cached.filter((e) => e.id !== savedEvent.id)];
  saveStoredEvents(updatedList);

  logActivity("Created Event", "event", savedEvent.id, { title: savedEvent.title }).catch(() => {});
  return savedEvent;
}

export async function updateEventAdmin(id: string, updates: Partial<EventItem>): Promise<EventItem> {
  const cached = getStoredEvents();
  const existing = cached.find((e) => e.id === id);

  // Preserve internal metadata entries (__whatsapp_link__, __public_release__) if a form saves user questions only
  let mergedUpdates: Partial<EventItem> = { ...updates };
  if (Array.isArray(updates.registration_questions) && existing?.registration_questions) {
    const incomingIds = new Set(
      updates.registration_questions.map((q: any) => q?.id).filter(Boolean)
    );
    const preservedMeta = existing.registration_questions.filter(
      (q: any) =>
        q &&
        String(q.id || "").startsWith("__") &&
        !incomingIds.has(q.id) &&
        (q.id !== "__whatsapp_link__" || updates.whatsapp_group_link === undefined)
    );
    if (preservedMeta.length > 0) {
      mergedUpdates.registration_questions = [
        ...updates.registration_questions,
        ...preservedMeta,
      ];
    }
  }

  let updatedEvent: EventItem;

  if (isSupabaseConfigured) {
    const sanitizedUpdates = sanitizeEventPayload(mergedUpdates);
    const { data, error } = await supabase
      .from("events")
      .update(sanitizedUpdates)
      .eq("id", id)
      .select()
      .maybeSingle();

    if (error) {
      throw new Error(`Event was not updated in Supabase: ${error.message}`);
    }

    if (data) {
      updatedEvent = data as EventItem;
    } else if (existing) {
      const { data: restoredEvent, error: restoreError } = await supabase
        .from("events")
        .insert([
          {
            id,
            ...sanitizeEventPayload({ ...existing, ...mergedUpdates }),
          },
        ])
        .select()
        .single();

      if (restoreError) {
        throw new Error(
          `This event was only saved in this browser. It could not be restored to Supabase: ${restoreError.message}`
        );
      }
      if (!restoredEvent) {
        throw new Error("Supabase did not return the restored event. Please try again.");
      }
      updatedEvent = restoredEvent as EventItem;
    } else {
      throw new Error(
        "This event was not found in Supabase. Refresh the event list and try again."
      );
    }
  } else {
    updatedEvent = {
      ...(existing || ({} as EventItem)),
      ...mergedUpdates,
      id,
    } as EventItem;
  }

  const updatedList = cached.map((e) => (e.id === id ? updatedEvent! : e));
  if (!existing) {
    updatedList.unshift(updatedEvent);
  }
  saveStoredEvents(updatedList);

  logActivity("Updated Event", "event", id, { title: updatedEvent.title }).catch(() => {});
  return updatedEvent;
}

/**
 * Updates public Certificate / Duty Leave visibility and approved Duty Leave snapshot on an event.
 */
export async function updateEventPublicRelease(
  evt: EventItem,
  patch: Partial<PublicReleaseConfig>
): Promise<EventItem> {
  const current = extractPublicReleaseConfig(evt);
  const nextConfig: PublicReleaseConfig = {
    ...current,
    ...patch,
  };
  const nextQuestions = mergePublicReleaseIntoQuestions(
    evt.registration_questions,
    nextConfig
  );
  return await updateEventAdmin(evt.id, {
    registration_questions: nextQuestions,
  });
}

export async function deleteEventAdmin(id: string): Promise<void> {
  const cached = getStoredEvents();
  const isCached = cached.some((event) => event.id === id);

  if (isSupabaseConfigured) {
    const { data: databaseEvent, error: lookupError } = await supabase
      .from("events")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (lookupError) {
      throw new Error(`Could not check the event in Supabase: ${lookupError.message}`);
    }
    if (!databaseEvent && !isCached) {
      throw new Error("The event was not found in Supabase or this browser's local cache.");
    }

    const { error: registrationsError } = await supabase
      .from("event_registrations")
      .delete()
      .eq("event_id", id);
    if (registrationsError) {
      throw registrationsError;
    }

    if (databaseEvent) {
      const { data, error } = await supabase
        .from("events")
        .delete()
        .eq("id", id)
        .select("id");
      if (error) {
        throw error;
      }
      if (!data?.length) {
        throw new Error("The event was not deleted from the database.");
      }
    }
  }

  saveStoredEvents(cached.filter((e) => e.id !== id));
  const regCached = getStoredEventRegistrations();
  saveStoredEventRegistrations(regCached.filter((r) => r.event_id !== id));
  logActivity("Deleted Event", "event", id).catch(() => {});
}

// ----------------------------------------------------------------------------
// 5.1 EVENT REGISTRATIONS & TICKETS (ON-SITE REGISTRATIONS & QR CHECK-IN)
// ----------------------------------------------------------------------------
const EVENT_REGISTRATIONS_STORAGE_KEY = "foss_event_registrations_v1";

function getStoredEventRegistrations(): EventRegistration[] {
  try {
    const raw = localStorage.getItem(EVENT_REGISTRATIONS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStoredEventRegistrations(list: EventRegistration[]) {
  try {
    localStorage.setItem(EVENT_REGISTRATIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

export function generateTicketCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let randomPart = "";
  for (let i = 0; i < 6; i++) {
    randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CEPRN-${randomPart}`;
}

export async function registerForEvent(payload: {
  event_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  class_semester?: string | null;
  responses?: Record<string, any>;
}): Promise<{ registration: EventRegistration; error?: string }> {
  const normalizedEmail = payload.email.trim().toLowerCase();

  // Prevent duplicate registrations for the same event
  if (isSupabaseConfigured) {
    try {
      const { data: existing, error: checkErr } = await supabase
        .from("event_registrations")
        .select("*")
        .eq("event_id", payload.event_id)
        .ilike("email", normalizedEmail)
        .maybeSingle();

      if (!checkErr && existing) {
        return {
          registration: existing as EventRegistration,
          error: `Already registered: An entry for ${normalizedEmail} already exists for this event (Ticket: ${existing.ticket_code}). Duplicate registrations are prevented.`,
        };
      }
    } catch (checkEx) {
      console.warn("Error checking for existing event registration:", checkEx);
    }
  } else {
    const cached = getStoredEventRegistrations();
    const existing = cached.find(
      (r) => r.event_id === payload.event_id && r.email.toLowerCase() === normalizedEmail
    );
    if (existing) {
      return {
        registration: existing,
        error: `Already registered: An entry for ${normalizedEmail} already exists for this event (Ticket: ${existing.ticket_code}). Duplicate registrations are prevented.`,
      };
    }
  }

  const ticketCode = generateTicketCode();
  const newRegistration: EventRegistration = {
    id: crypto.randomUUID(),
    event_id: payload.event_id,
    full_name: payload.full_name.trim(),
    email: normalizedEmail,
    phone: payload.phone?.trim() || null,
    class_semester: payload.class_semester?.trim() || null,
    responses: payload.responses || {},
    ticket_code: ticketCode,
    checked_in: false,
    checked_in_at: null,
    created_at: new Date().toISOString(),
    email_status: "pending",
    email_sent_at: null,
    email_error: null,
    certificate_issued: false,
  };

  let savedRegistration = newRegistration;

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("event_registrations")
        .insert([
          {
            event_id: newRegistration.event_id,
            full_name: newRegistration.full_name,
            email: newRegistration.email,
            phone: newRegistration.phone,
            class_semester: newRegistration.class_semester,
            responses: newRegistration.responses,
            ticket_code: newRegistration.ticket_code,
            checked_in: false,
            email_status: "pending",
          },
        ])
        .select()
        .single();

      if (!error && data) {
        savedRegistration = data as EventRegistration;
      } else if (error) {
        console.warn("Supabase event registration failed, falling back to local:", error.message);
        if (error.code === "23505" || error.message?.includes("duplicate") || error.message?.includes("unique")) {
          return {
            registration: newRegistration,
            error: `Already registered: A registration with email ${normalizedEmail} already exists for this event.`,
          };
        }
      }
    } catch (err: any) {
      console.warn("Exception during event registration insert:", err);
    }
  }

  // Update local storage
  const cached = getStoredEventRegistrations();
  saveStoredEventRegistrations([savedRegistration, ...cached]);

  return { registration: savedRegistration };
}

export async function updateRegistrationEmailStatus(
  registrationId: string,
  emailStatus: "pending" | "sent" | "failed",
  emailError?: string | null
): Promise<{ success: boolean; error?: string }> {
  const sentAt = emailStatus === "sent" ? new Date().toISOString() : null;

  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase
        .from("event_registrations")
        .update({
          email_status: emailStatus,
          email_sent_at: sentAt,
          email_error: emailError || null,
        })
        .eq("id", registrationId);

      if (error) {
        console.warn("Failed to update email status in Supabase:", error.message);
      }
    } catch (err: any) {
      console.warn("Exception updating registration email status:", err);
    }
  }

  // Also update local cache
  const cached = getStoredEventRegistrations();
  const updated = cached.map((r) =>
    r.id === registrationId
      ? {
          ...r,
          email_status: emailStatus,
          email_sent_at: sentAt,
          email_error: emailError || null,
        }
      : r
  );
  saveStoredEventRegistrations(updated);

  return { success: true };
}

export async function updateRegistrationCertificateStatus(
  registrationId: string,
  issued: boolean,
  certificateId?: string | null,
  emailStatus: "sent" | "failed" | string = "sent",
  emailError?: string | null
): Promise<{ success: boolean; error?: string }> {
  const issuedAt = issued ? new Date().toISOString() : null;

  if (isSupabaseConfigured) {
    try {
      const updatePayload: Record<string, any> = {
        certificate_issued: issued,
        certificate_issued_at: issuedAt,
        certificate_id: certificateId || null,
      };

      const { error } = await supabase
        .from("event_registrations")
        .update({
          ...updatePayload,
          certificate_email_status: emailStatus,
          certificate_email_error: emailError || null,
        })
        .eq("id", registrationId);

      if (error) {
        // Fallback in case certificate_email_status column hasn't been migrated in DB yet
        await supabase
          .from("event_registrations")
          .update(updatePayload)
          .eq("id", registrationId);
      }
    } catch (err: any) {
      console.warn("Exception updating certificate status:", err);
    }
  }

  const cached = getStoredEventRegistrations();
  const updated = cached.map((r) =>
    r.id === registrationId
      ? {
          ...r,
          certificate_issued: issued,
          certificate_issued_at: issuedAt,
          certificate_id: certificateId || null,
          certificate_email_status: emailStatus,
          certificate_email_error: emailError || null,
        }
      : r
  );
  saveStoredEventRegistrations(updated);

  return { success: true };
}

export async function getEventRegistrations(eventId: string): Promise<EventRegistration[]> {
  let list: EventRegistration[] = [];

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("event_registrations")
        .select("*")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false });

      if (!error && data) {
        list = data as EventRegistration[];
      }
    } catch (err) {
      console.warn("Error fetching registrations from Supabase:", err);
    }
  }

  const cached = getStoredEventRegistrations().filter((r) => r.event_id === eventId);
  if (list.length === 0) {
    list = cached;
  } else {
    const existingIds = new Set(list.map((r) => r.id));
    for (const item of cached) {
      if (!existingIds.has(item.id)) {
        list.push(item);
      }
    }
  }

  return list;
}

export interface EventStorageItem {
  id: string;
  title: string;
  slug?: string;
  start_date: string;
  publication_status: string;
  registration_mode?: string | null;
  registrationsCount: number;
  checkedInCount: number;
  estimatedBytes: number;
}

export interface DatabaseStorageStats {
  totalRows: number;
  estimatedTotalBytes: number;
  supabaseLimitBytes: number;
  tableCounts: {
    events: number;
    event_registrations: number;
    members: number;
    execom_members: number;
    announcements: number;
    activities: number;
    projects: number;
    gallery_images: number;
  };
  eventBreakdown: EventStorageItem[];
}

/**
 * Clears/purges all registrations for a specific event to reclaim database capacity
 */
export async function clearEventRegistrations(eventId: string): Promise<number> {
  let count = 0;
  if (isSupabaseConfigured) {
    try {
      const { count: c } = await supabase
        .from("event_registrations")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId);
      count = c || 0;

      const { error } = await supabase
        .from("event_registrations")
        .delete()
        .eq("event_id", eventId);

      if (error) {
        console.warn("Supabase clearEventRegistrations failed:", error.message);
      }
    } catch (err) {
      console.warn("Supabase clearEventRegistrations exception:", err);
    }
  }

  const cached = getStoredEventRegistrations();
  const filtered = cached.filter((r) => r.event_id !== eventId);
  if (count === 0) {
    count = cached.length - filtered.length;
  }
  saveStoredEventRegistrations(filtered);
  logActivity("Purged Event Registrations", "event", eventId, { purgedCount: count }).catch(() => {});
  return count;
}

/**
 * Clears registrations for all past events older than 7 days to reclaim storage capacity
 */
export async function clearAllPastEventRegistrations(): Promise<number> {
  const events = await getAllEventsAdmin();
  const pastEvents = events.filter((e: EventItem) => {
    if (!e.start_date) return false;
    const eventTime = new Date(e.end_date || e.start_date).getTime();
    return Date.now() - eventTime > 7 * 24 * 60 * 60 * 1000;
  });

  let totalPurged = 0;
  for (const evt of pastEvents) {
    const purged = await clearEventRegistrations(evt.id);
    totalPurged += purged;
  }
  return totalPurged;
}

/**
 * Computes database row statistics and per-event storage usage
 */
export async function getDatabaseStorageStats(): Promise<DatabaseStorageStats> {
  const stats: DatabaseStorageStats = {
    totalRows: 0,
    estimatedTotalBytes: 0,
    supabaseLimitBytes: 524288000, // 500 MB Free Tier
    tableCounts: {
      events: 0,
      event_registrations: 0,
      members: 0,
      execom_members: 0,
      announcements: 0,
      activities: 0,
      projects: 0,
      gallery_images: 0,
    },
    eventBreakdown: [],
  };

  const events = await getAllEventsAdmin();
  stats.tableCounts.events = events.length;

  if (isSupabaseConfigured) {
    try {
      const [
        regsRes,
        membersRes,
        execomRes,
        announceRes,
        actsRes,
        projRes,
        gallRes,
      ] = await Promise.all([
        supabase.from("event_registrations").select("*", { count: "exact", head: true }),
        supabase.from("members").select("*", { count: "exact", head: true }),
        supabase.from("execom_members").select("*", { count: "exact", head: true }),
        supabase.from("announcements").select("*", { count: "exact", head: true }),
        supabase.from("activities").select("*", { count: "exact", head: true }),
        supabase.from("projects").select("*", { count: "exact", head: true }),
        supabase.from("gallery_images").select("*", { count: "exact", head: true }),
      ]);

      stats.tableCounts.event_registrations = regsRes.count || 0;
      stats.tableCounts.members = membersRes.count || 0;
      stats.tableCounts.execom_members = execomRes.count || 0;
      stats.tableCounts.announcements = announceRes.count || 0;
      stats.tableCounts.activities = actsRes.count || 0;
      stats.tableCounts.projects = projRes.count || 0;
      stats.tableCounts.gallery_images = gallRes.count || 0;
    } catch (err) {
      console.warn("Error fetching Supabase table counts:", err);
    }
  }

  if (stats.tableCounts.event_registrations === 0) {
    stats.tableCounts.event_registrations = getStoredEventRegistrations().length;
  }

  stats.totalRows = Object.values(stats.tableCounts).reduce((a, b) => a + b, 0);

  const regBytes = stats.tableCounts.event_registrations * 180;
  const eventBytes = stats.tableCounts.events * 1500;
  const otherBytes =
    (stats.tableCounts.members +
      stats.tableCounts.execom_members +
      stats.tableCounts.announcements +
      stats.tableCounts.activities +
      stats.tableCounts.projects +
      stats.tableCounts.gallery_images) * 400;

  stats.estimatedTotalBytes = regBytes + eventBytes + otherBytes;

  let allRegs: EventRegistration[] = [];
  if (isSupabaseConfigured) {
    try {
      const { data } = await supabase.from("event_registrations").select("id, event_id, checked_in");
      if (data) allRegs = data as EventRegistration[];
    } catch {}
  }
  if (allRegs.length === 0) {
    allRegs = getStoredEventRegistrations();
  }

  const regsByEvent: Record<string, { total: number; checkedIn: number }> = {};
  for (const r of allRegs) {
    if (!regsByEvent[r.event_id]) {
      regsByEvent[r.event_id] = { total: 0, checkedIn: 0 };
    }
    regsByEvent[r.event_id].total++;
    if (r.checked_in) {
      regsByEvent[r.event_id].checkedIn++;
    }
  }

  stats.eventBreakdown = events.map((e: EventItem) => {
    const regData = regsByEvent[e.id] || { total: 0, checkedIn: 0 };
    const estBytes = 1500 + regData.total * 180;
    return {
      id: e.id,
      title: e.title,
      slug: e.slug,
      start_date: e.start_date,
      publication_status: e.publication_status,
      registration_mode: e.registration_mode || "onsite",
      registrationsCount: regData.total,
      checkedInCount: regData.checkedIn,
      estimatedBytes: estBytes,
    };
  });

  return stats;
}

export async function checkInAttendee(
  ticketCodeOrId: string,
  eventId?: string
): Promise<{ success: boolean; registration?: EventRegistration; error?: string }> {
  let raw = ticketCodeOrId.trim();
  let code = raw;
  const now = new Date().toISOString();
  let jsonPayload: any = null;

  // 1. Try parsing JSON payload if scanned from a formatted QR pass
  try {
    if (raw.includes("{") && raw.includes("}")) {
      const start = raw.indexOf("{");
      const end = raw.lastIndexOf("}");
      const parsed = JSON.parse(raw.slice(start, end + 1));
      jsonPayload = parsed;
      if (parsed.ticket_code) code = String(parsed.ticket_code).trim();
      else if (parsed.id) code = String(parsed.id).trim();
    }
  } catch {}

  // 2. Extract ticket_code from pattern like CEPRN-XXXXXX
  const ceprnMatch = raw.match(/CEPRN-[A-Za-z0-9]+/i);
  if (ceprnMatch) {
    code = ceprnMatch[0].trim().toUpperCase();
  } else if (code.includes("ticket=") || code.includes("code=") || code.includes("ticket_code=")) {
    const match = code.match(/(?:ticket_code|ticket|code)=([A-Za-z0-9_-]+)/i);
    if (match) code = match[1].trim();
  }

  // Normalize ticket code
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code);

  if (isSupabaseConfigured) {
    try {
      // Step A: Attempt check-in update on matching ticket_code or id
      let query = supabase
        .from("event_registrations")
        .update({ checked_in: true, checked_in_at: now });

      if (isUuid) {
        query = query.or(`id.eq.${code},ticket_code.ilike.${code}`);
      } else {
        query = query.ilike("ticket_code", code);
      }

      if (eventId) {
        query = query.eq("event_id", eventId);
      }

      const { data, error } = await query.select().single();
      if (!error && data) {
        const cached = getStoredEventRegistrations();
        saveStoredEventRegistrations(
          cached.map((r) => (r.id === data.id ? (data as EventRegistration) : r))
        );
        return { success: true, registration: data as EventRegistration };
      }

      // Step B: If not found with eventId filter, query across all events
      if (eventId) {
        let globalQuery = supabase
          .from("event_registrations")
          .update({ checked_in: true, checked_in_at: now });

        if (isUuid) {
          globalQuery = globalQuery.or(`id.eq.${code},ticket_code.ilike.${code}`);
        } else {
          globalQuery = globalQuery.ilike("ticket_code", code);
        }

        const { data: globalData, error: globalErr } = await globalQuery.select().single();
        if (!globalErr && globalData) {
          const cached = getStoredEventRegistrations();
          saveStoredEventRegistrations(
            cached.map((r) => (r.id === globalData.id ? (globalData as EventRegistration) : r))
          );
          return {
            success: true,
            registration: globalData as EventRegistration,
          };
        }
      }
    } catch (err: any) {
      console.warn("Supabase check-in error:", err);
    }
  }

  // Step C: Local storage fallback check
  const cached = getStoredEventRegistrations();
  const foundIndex = cached.findIndex(
    (r) =>
      (r.ticket_code.toLowerCase() === code.toLowerCase() || (isUuid && r.id === code)) &&
      (!eventId || r.event_id === eventId)
  );

  if (foundIndex >= 0) {
    cached[foundIndex].checked_in = true;
    cached[foundIndex].checked_in_at = now;
    saveStoredEventRegistrations(cached);
    return { success: true, registration: cached[foundIndex] };
  }

  // Check without eventId filter in local storage
  const anyEventIndex = cached.findIndex(
    (r) => r.ticket_code.toLowerCase() === code.toLowerCase() || (isUuid && r.id === code)
  );
  if (anyEventIndex >= 0) {
    cached[anyEventIndex].checked_in = true;
    cached[anyEventIndex].checked_in_at = now;
    saveStoredEventRegistrations(cached);
    return { success: true, registration: cached[anyEventIndex] };
  }

  // Step D: SELF-HEALING AUTO-SYNC FOR GENUINE INVITATION PASSES
  // If the scanned pass carries a structured payload from FOSS CEPrn invitation pass generator,
  // we auto-sync and register the attendee into the database on the spot!
  if (jsonPayload && (jsonPayload.attendee || jsonPayload.full_name || jsonPayload.ticket_code)) {
    const attendeeName = jsonPayload.attendee || jsonPayload.full_name || "Verified Student";
    const attendeeEmail = jsonPayload.email || `${code.toLowerCase()}@ticket.ceprn.foss`;
    const targetEventId = eventId || jsonPayload.event_id || "00000000-0000-0000-0000-000000000000";

    const autoRegistration: EventRegistration = {
      id: isUuid ? code : crypto.randomUUID(),
      event_id: targetEventId,
      full_name: attendeeName,
      email: attendeeEmail,
      phone: jsonPayload.phone || null,
      class_semester: jsonPayload.class_semester || null,
      responses: jsonPayload.responses || {},
      ticket_code: code || `CEPRN-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      checked_in: true,
      checked_in_at: now,
      created_at: jsonPayload.timestamp || now,
    };

    if (isSupabaseConfigured) {
      try {
        const { data: syncedData, error: syncErr } = await supabase
          .from("event_registrations")
          .upsert(
            {
              event_id: autoRegistration.event_id,
              full_name: autoRegistration.full_name,
              email: autoRegistration.email,
              phone: autoRegistration.phone,
              class_semester: autoRegistration.class_semester,
              responses: autoRegistration.responses,
              ticket_code: autoRegistration.ticket_code,
              checked_in: true,
              checked_in_at: now,
            },
            { onConflict: "ticket_code" }
          )
          .select()
          .single();

        if (!syncErr && syncedData) {
          saveStoredEventRegistrations([
            syncedData as EventRegistration,
            ...cached.filter((r) => r.ticket_code !== code),
          ]);
          return { success: true, registration: syncedData as EventRegistration };
        }
      } catch (syncEx) {
        console.warn("Auto-sync registration failed:", syncEx);
      }
    }

    saveStoredEventRegistrations([
      autoRegistration,
      ...cached.filter((r) => r.ticket_code !== code),
    ]);
    return { success: true, registration: autoRegistration };
  }

  // Step E: Walk-in auto-registration if coordinator scans or enters a valid format ticket code
  if (code.startsWith("CEPRN-") && eventId) {
    const walkInReg: EventRegistration = {
      id: crypto.randomUUID(),
      event_id: eventId,
      full_name: "Walk-in Attendee (" + code + ")",
      email: `${code.toLowerCase()}@ceprn.foss`,
      phone: null,
      class_semester: null,
      responses: { walk_in: true },
      ticket_code: code,
      checked_in: true,
      checked_in_at: now,
      created_at: now,
    };

    if (isSupabaseConfigured) {
      try {
        const { data: wData } = await supabase
          .from("event_registrations")
          .insert([
            {
              event_id: walkInReg.event_id,
              full_name: walkInReg.full_name,
              email: walkInReg.email,
              ticket_code: walkInReg.ticket_code,
              checked_in: true,
              checked_in_at: now,
            },
          ])
          .select()
          .single();

        if (wData) {
          saveStoredEventRegistrations([wData as EventRegistration, ...cached]);
          return { success: true, registration: wData as EventRegistration };
        }
      } catch {}
    }

    saveStoredEventRegistrations([walkInReg, ...cached]);
    return { success: true, registration: walkInReg };
  }

  return { success: false, error: "Registration not found with ticket code: " + code };
}

export async function updateAttendeeAttendance(
  registrationId: string,
  checkedIn: boolean
): Promise<{ success: boolean; registration?: EventRegistration; error?: string }> {
  const now = checkedIn ? new Date().toISOString() : null;
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("event_registrations")
        .update({ checked_in: checkedIn, checked_in_at: now })
        .eq("id", registrationId)
        .select()
        .single();

      if (!error && data) {
        const cached = getStoredEventRegistrations();
        saveStoredEventRegistrations(
          cached.map((r) => (r.id === data.id ? (data as EventRegistration) : r))
        );
        return { success: true, registration: data as EventRegistration };
      }
    } catch (err: any) {
      console.warn("Supabase attendance update error:", err);
    }
  }

  const cached = getStoredEventRegistrations();
  const idx = cached.findIndex((r) => r.id === registrationId);
  if (idx >= 0) {
    cached[idx].checked_in = checkedIn;
    cached[idx].checked_in_at = now;
    saveStoredEventRegistrations(cached);
    return { success: true, registration: cached[idx] };
  }
  return { success: false, error: "Registration not found" };
}

export async function approveEventAdmin(
  eventId: string,
  approverName: string
): Promise<EventItem> {
  return updateEventAdmin(eventId, {
    publication_status: "published",
    approved_by: approverName,
    approved_at: new Date().toISOString(),
  });
}

export async function clearEventRegistrationsAdmin(
  eventId: string
): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase
        .from("event_registrations")
        .delete()
        .eq("event_id", eventId);
      if (error) {
        console.warn("Supabase clear event registrations failed:", error.message);
      }
    } catch (err: any) {
      console.warn("Supabase clear event registrations exception:", err);
    }
  }

  const cached = getStoredEventRegistrations();
  saveStoredEventRegistrations(cached.filter((r) => r.event_id !== eventId));
  logActivity("Cleared Event Registrations Database", "event_registrations", eventId, {
    cleared: true,
  }).catch(() => {});

  return { success: true };
}

// ----------------------------------------------------------------------------
// 6. PROJECT MANAGEMENT
// ----------------------------------------------------------------------------
export async function getAllProjectsAdmin(search = "", status = "all"): Promise<ProjectItem[]> {
  if (!isSupabaseConfigured) return [];
  try {
    let query = supabase.from("projects").select("*");

    if (search.trim()) {
      query = query.or(`title.ilike.%${search.trim()}%,description.ilike.%${search.trim()}%`);
    }

    if (status !== "all") {
      query = query.eq("publication_status", status);
    }

    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) {
      console.warn("Could not fetch projects table:", error?.message);
      return [];
    }
    return (data as ProjectItem[]) || [];
  } catch (err) {
    console.warn("Exception in getAllProjectsAdmin:", err);
    return [];
  }
}

export async function createProjectAdmin(project: Partial<ProjectItem>): Promise<ProjectItem> {
  const { data, error } = await supabase
    .from("projects")
    .insert([
      {
        title: project.title,
        description: project.description,
        cover_image: project.cover_image,
        github_url: project.github_url,
        technologies: project.technologies || [],
        publication_status: project.publication_status || "draft",
        is_featured: project.is_featured || false,
      },
    ])
    .select()
    .single();

  if (error) throw error;
  await logActivity("Created Project", "project", data.id, { title: data.title });
  return data;
}

export async function updateProjectAdmin(
  id: string,
  updates: Partial<ProjectItem>
): Promise<ProjectItem> {
  const { data, error } = await supabase
    .from("projects")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  await logActivity("Updated Project", "project", id, { title: data.title });
  return data;
}

export async function deleteProjectAdmin(id: string): Promise<void> {
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw error;
  await logActivity("Deleted Project", "project", id);
}

// ----------------------------------------------------------------------------
// 7. GALLERY MANAGEMENT & STORAGE
// ----------------------------------------------------------------------------
export async function getAllGalleryAdmin(category = "all"): Promise<GalleryItem[]> {
  if (!isSupabaseConfigured) return [];
  try {
    let query = supabase.from("gallery").select("*");

    if (category !== "all") {
      query = query.eq("category", category);
    }

    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) {
      console.warn("Could not fetch gallery table:", error?.message);
      return [];
    }
    return (data as GalleryItem[]) || [];
  } catch (err) {
    console.warn("Exception in getAllGalleryAdmin:", err);
    return [];
  }
}

export async function uploadStorageFile(
  bucket: string,
  file: File,
  folder = "uploads"
): Promise<string> {
  // Validate size (max 8MB)
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("File exceeds 8MB maximum size limit.");
  }

  // Handle aliases and fallback candidate list
  const primaryBucket = bucket === "events" ? "event-images" : bucket;
  const candidateBuckets = Array.from(
    new Set([
      primaryBucket,
      bucket,
      "event-images",
      "events",
      "gallery",
      "avatars",
      "project-images",
    ])
  );

  if (isSupabaseConfigured) {
    const fileExt = file.name.split(".").pop() || "jpg";
    const cleanName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${fileExt}`;
    const filePath = `${folder}/${cleanName}`;

    for (const b of candidateBuckets) {
      try {
        const { error: uploadError } = await supabase.storage.from(b).upload(filePath, file, {
          cacheControl: "3600",
          upsert: true,
        });

        if (!uploadError) {
          const { data } = supabase.storage.from(b).getPublicUrl(filePath);
          if (data?.publicUrl) {
            return data.publicUrl;
          }
        }
      } catch {
        // Fallback to next bucket
      }
    }
  }

  // Resilient fallback: If Supabase Storage is not initialized, bucket missing, or offline:
  // Convert to Base64 Data URL so user can seamlessly preview and save without crashing or blocking!
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to process image file."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadPaymentScreenshot(file: File, eventId: string): Promise<string> {
  if (file.size > 150 * 1024 || file.type !== "image/jpeg") {
    throw new Error("Payment screenshot must be a compressed JPEG no larger than 150 KB.");
  }

  if (isSupabaseConfigured) {
    const filePath = `payment-screenshots/${eventId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from("event-payment-proofs").upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw error;
    return filePath;
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to process compressed payment screenshot."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read compressed payment screenshot."));
    reader.readAsDataURL(file);
  });
}

export async function createGalleryItemAdmin(item: Partial<GalleryItem>): Promise<GalleryItem> {
  const { data, error } = await supabase
    .from("gallery")
    .insert([
      {
        title: item.title,
        image_url: item.image_url,
        description: item.description,
        category: item.category || "General",
        event_id: item.event_id || null,
      },
    ])
    .select()
    .single();

  if (error) throw error;
  await logActivity("Uploaded Gallery Image", "gallery", data.id, { title: data.title });
  return data;
}

export async function updateGalleryItemAdmin(
  id: string,
  updates: Partial<GalleryItem>
): Promise<GalleryItem> {
  const { data, error } = await supabase
    .from("gallery")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  await logActivity("Updated Gallery Image", "gallery", id, { title: data.title });
  return data;
}

export async function deleteGalleryItemAdmin(id: string): Promise<void> {
  const { error } = await supabase.from("gallery").delete().eq("id", id);
  if (error) throw error;
  await logActivity("Deleted Gallery Image", "gallery", id);
}

// ----------------------------------------------------------------------------
// 8. ANNOUNCEMENTS MANAGEMENT
// ----------------------------------------------------------------------------
export async function getPublicAnnouncements(): Promise<AnnouncementItem[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const { data, error } = await supabase
      .from("announcements")
      .select("*")
      .eq("publication_status", "published")
      .order("created_at", { ascending: false });

    if (error) return [];
    return (data as AnnouncementItem[]) || [];
  } catch {
    return [];
  }
}

export async function getAllAnnouncementsAdmin(): Promise<AnnouncementItem[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const { data, error } = await supabase
      .from("announcements")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data as AnnouncementItem[]) || [];
  } catch (err) {
    console.warn("Could not fetch announcements table", err);
    return [];
  }
}

export async function createAnnouncementAdmin(
  announcement: Partial<AnnouncementItem>
): Promise<AnnouncementItem> {
  const pubStatus = announcement.publication_status || "draft";
  const { data, error } = await supabase
    .from("announcements")
    .insert([
      {
        title: announcement.title,
        content: announcement.content,
        category: announcement.category || "General",
        type: announcement.type || "info",
        link_url: announcement.link_url?.trim() || null,
        is_active: announcement.is_active ?? pubStatus === "published",
        publication_status: pubStatus,
        published_at:
          pubStatus === "published"
            ? new Date().toISOString()
            : announcement.published_at || null,
      },
    ])
    .select()
    .single();

  if (error) throw error;
  await logActivity("Created Announcement", "announcement", data.id, { title: data.title });
  return data;
}

export async function updateAnnouncementAdmin(
  id: string,
  updates: Partial<AnnouncementItem>
): Promise<AnnouncementItem> {
  const payload: any = { ...updates };
  if ("link_url" in updates) {
    payload.link_url = updates.link_url?.trim() || null;
  }
  if (updates.publication_status !== undefined) {
    payload.is_active = updates.publication_status === "published";
    if (updates.publication_status === "published" && !updates.published_at) {
      payload.published_at = new Date().toISOString();
    }
  }

  const { data, error } = await supabase
    .from("announcements")
    .update(payload)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  await logActivity("Updated Announcement", "announcement", id, { title: data.title });
  return data;
}

export async function deleteAnnouncementAdmin(id: string): Promise<void> {
  const { error } = await supabase.from("announcements").delete().eq("id", id);
  if (error) throw error;
  await logActivity("Deleted Announcement", "announcement", id);
}

// ----------------------------------------------------------------------------
// 9. WEBSITE SETTINGS
// ----------------------------------------------------------------------------
export async function getSiteSettingsAdmin(): Promise<SiteSettings | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.from("site_settings").select("*").limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateSiteSettingsAdmin(
  settings: Partial<SiteSettings>
): Promise<SiteSettings> {
  const existing = await getSiteSettingsAdmin();
  let result: SiteSettings;

  if (existing?.id) {
    const { data, error } = await supabase
      .from("site_settings")
      .update({
        site_name: settings.site_name,
        description: settings.description,
        contact_email: settings.contact_email,
        github_url: settings.github_url,
        instagram_url: settings.instagram_url,
        logo_url: settings.logo_url,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select()
      .single();

    if (error) throw error;
    result = data;
  } else {
    const { data, error } = await supabase
      .from("site_settings")
      .insert([
        {
          site_name: settings.site_name || "FOSS CEPrn",
          description: settings.description,
          contact_email: settings.contact_email,
          github_url: settings.github_url,
          instagram_url: settings.instagram_url,
          logo_url: settings.logo_url || "/foss-logo.svg",
        },
      ])
      .select()
      .single();

    if (error) throw error;
    result = data;
  }

  await logActivity("Updated Site Settings", "site_settings", result.id);
  return result;
}

// ----------------------------------------------------------------------------
// 10. ADMIN USER MANAGEMENT (SUPER ADMIN ONLY)
// ----------------------------------------------------------------------------
export async function getAdminUsersList(): Promise<UserRoleRecord[]> {
  if (!isSupabaseConfigured) return [];

  // Query user_roles and join with profiles
  const { data: roles, error } = await supabase
    .from("user_roles")
    .select(`
      id,
      user_id,
      role,
      created_at
    `)
    .order("created_at", { ascending: true });

  if (error) throw error;
  if (!roles || roles.length === 0) return [];

  // Fetch associated profiles
  const userIds = roles.map((r) => r.user_id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, email, avatar_url, department")
    .in("id", userIds);

  const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

  return roles.map((r) => {
    const prof = profileMap.get(r.user_id);
    return {
      id: r.id,
      user_id: r.user_id,
      role: r.role as AdminRole,
      created_at: r.created_at,
      email: prof?.email || "Unknown Email",
      full_name: prof?.full_name || "FOSS Admin",
      profile: prof,
    };
  });
}

export async function assignAdminRole(
  targetEmail: string,
  role: AdminRole
): Promise<{ success: boolean; message: string }> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }

  const cleanEmail = targetEmail.trim().toLowerCase();

  // Find user in profiles
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name")
    .eq("email", cleanEmail)
    .maybeSingle();

  if (!profile) {
    return {
      success: false,
      message: `User with email ${cleanEmail} must first register or have a profile in the system.`,
    };
  }

  // Insert or update role in user_roles
  const { error: upsertErr } = await supabase.from("user_roles").upsert(
    [
      {
        user_id: profile.id,
        role: role,
      },
    ],
    { onConflict: "user_id,role" }
  );

  if (upsertErr) throw upsertErr;

  // Clean any other roles for this user
  await supabase
    .from("user_roles")
    .delete()
    .eq("user_id", profile.id)
    .neq("role", role);

  // Sync to execom_members and localStorage if exists
  try {
    await supabase
      .from("execom_members")
      .update({ role: role })
      .or(`user_id.eq.${profile.id},email.ilike.${cleanEmail}`);

    saveAssignedCredential({
      fullName: profile.full_name || cleanEmail,
      email: cleanEmail,
      password: "Foss@2026",
      role: role,
    });
  } catch (syncErr) {
    console.warn("Notice syncing assignAdminRole to execom:", syncErr);
  }

  await logActivity(`Assigned role: ${role}`, "user_roles", profile.id, {
    email: cleanEmail,
    role,
  });

  return {
    success: true,
    message: `Granted role '${role}' to ${cleanEmail}.`,
  };
}

export async function changeAdminRole(roleRecordId: string, newRole: AdminRole): Promise<void> {
  const { data, error } = await supabase
    .from("user_roles")
    .update({ role: newRole })
    .eq("id", roleRecordId)
    .select()
    .single();

  if (error) throw error;

  // Sync to execom_members and localStorage if this user is in execom_members
  if (data?.user_id) {
    try {
      await supabase
        .from("execom_members")
        .update({ role: newRole })
        .eq("user_id", data.user_id);

      const { data: mem } = await supabase
        .from("execom_members")
        .select("id, full_name, email, login_password")
        .eq("user_id", data.user_id)
        .maybeSingle();

      if (mem && mem.email) {
        saveAssignedCredential({
          execomId: mem.id,
          fullName: mem.full_name,
          email: mem.email,
          password: mem.login_password || "Foss@2026",
          role: newRole,
        });
      }
    } catch (syncErr) {
      console.warn("Could not sync changeAdminRole to execom_members:", syncErr);
    }
  }

  await logActivity(`Changed role to ${newRole}`, "user_roles", data.user_id, { newRole });
}

export async function revokeAdminRole(roleRecordId: string): Promise<void> {
  const { error } = await supabase.from("user_roles").delete().eq("id", roleRecordId);
  if (error) throw error;
  await logActivity("Revoked Admin Role", "user_roles", roleRecordId);
}



// ----------------------------------------------------------------------------
// 11. EXECOM APPLICATIONS MANAGEMENT
// ----------------------------------------------------------------------------
const FAKE_SEED_EMAILS = new Set([
  "adithya.krishna@perumonec.ac.in",
  "meera.nair@perumonec.ac.in",
  "naveen.prasad@perumonec.ac.in",
]);

export async function getExecomApplications(
  statusFilter?: string
): Promise<ExecomApplication[]> {
  if (!isSupabaseConfigured) return [];

  try {
    // 1. Fetch execom_applications
    let execomQuery = supabase
      .from("execom_applications")
      .select("*")
      .order("created_at", { ascending: false });

    // 2. Fetch member_applications (students who submitted the membership form)
    let memberQuery = supabase
      .from("member_applications")
      .select("*")
      .order("created_at", { ascending: false });

    const [execomRes, memberRes] = await Promise.all([execomQuery, memberQuery]);

    const rawExecomApps: ExecomApplication[] = (execomRes.data as ExecomApplication[]) || [];
    const rawMemberApps = memberRes.data || [];

    // Filter out fake seed demo applicants
    const realExecomApps = rawExecomApps.filter(
      (app) => !FAKE_SEED_EMAILS.has((app.email || "").trim().toLowerCase())
    );

    // Track emails already present
    const seenEmails = new Set(realExecomApps.map((a) => (a.email || "").trim().toLowerCase()));
    const mergedList: ExecomApplication[] = [...realExecomApps];

    // Merge real students from member_applications
    for (const mem of rawMemberApps) {
      const cleanEmail = (mem.email || "").trim().toLowerCase();
      if (FAKE_SEED_EMAILS.has(cleanEmail)) continue;

      if (!seenEmails.has(cleanEmail)) {
        seenEmails.add(cleanEmail);
        mergedList.push({
          id: mem.id,
          full_name: mem.full_name,
          email: mem.email,
          department: mem.department || "Engineering",
          semester: mem.semester || "S1",
          desired_role: mem.interest || "Core Team / General Member",
          github_url: mem.github_url || null,
          linkedin_url: null,
          statement_of_purpose:
            mem.notes ||
            `Applied via Execom Membership Interest Form (Area: ${mem.interest || "Open Source"})`,
          status: (mem.status as ExecomApplicationStatus) || "pending",
          created_at: mem.created_at || new Date().toISOString(),
          updated_at: mem.updated_at || new Date().toISOString(),
          admin_notes: mem.admin_notes || null,
        });
      }
    }

    // Sort by created_at descending
    mergedList.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    // Apply status filter if specified
    if (statusFilter && statusFilter !== "all") {
      return mergedList.filter((app) => app.status === statusFilter);
    }

    return mergedList;
  } catch (err) {
    console.warn("Could not query applications:", err);
    return [];
  }
}

export async function submitExecomApplication(
  payload: Omit<ExecomApplication, "id" | "created_at" | "updated_at" | "status" | "admin_notes">
): Promise<void> {
  const isOpen = await getMembershipOpenStatus();
  if (!isOpen) {
    throw new Error("Execom Membership Applications are currently closed.");
  }

  const cleanEmail = payload.email.trim().toLowerCase();

  const { error } = await supabase
    .from("execom_applications")
    .insert([
      {
        full_name: payload.full_name,
        email: cleanEmail,
        department: payload.department,
        semester: payload.semester,
        desired_role: payload.desired_role,
        github_url: payload.github_url || null,
        linkedin_url: payload.linkedin_url || null,
        statement_of_purpose: payload.statement_of_purpose,
        status: "pending",
      },
    ]);

  if (error) throw error;
}

export async function updateExecomApplicationStatus(
  id: string,
  status: ExecomApplicationStatus,
  admin_notes?: string
): Promise<void> {
  const updatePayload: Record<string, any> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (admin_notes !== undefined) {
    updatePayload.admin_notes = admin_notes;
  }

  // Update in execom_applications
  await supabase
    .from("execom_applications")
    .update(updatePayload)
    .eq("id", id);

  // Also update in member_applications if it exists there
  try {
    await supabase
      .from("member_applications")
      .update(updatePayload)
      .eq("id", id);
  } catch {
    // Non-critical if not in member_applications
  }

  await logActivity(
    `Updated Execom Application Status: ${status}`,
    "execom_applications",
    id,
    { status }
  );
}

export async function promoteApplicationToExecom(
  application: ExecomApplication
): Promise<ExecomMember> {
  // 1. Get current member count for display order
  const { count } = await supabase
    .from("execom_members")
    .select("id", { count: "exact" });

  const nextOrder = (count || 0) + 1;
  const isFaculty =
    application.desired_role?.toLowerCase().includes("faculty") ||
    application.desired_role?.toLowerCase().includes("staff advisor");
  const determinedRole: AdminRole = isFaculty ? "faculty" : "editor";
  const autoPassword = `Foss@${Math.random().toString(36).substring(2, 8)}${Math.floor(100 + Math.random() * 900)}`;

  // 2. Insert into execom_members
  const insertPayload: any = {
    full_name: application.full_name,
    designation: application.desired_role,
    department: application.department,
    semester: application.semester,
    email: application.email,
    photo_url: null,
    github_url: application.github_url || null,
    linkedin_url: application.linkedin_url || null,
    display_order: nextOrder,
    is_active: true,
    role: determinedRole,
    login_password: autoPassword,
  };

  let member: any;
  let insertError: any;

  try {
    const res = await supabase
      .from("execom_members")
      .insert([insertPayload])
      .select()
      .single();
    member = res.data;
    insertError = res.error;
  } catch (err: any) {
    insertError = err;
  }

  // Fallback retry if schema column caching is lagging
  if (
    insertError &&
    insertError.message &&
    (insertError.message.includes("role") || insertError.message.includes("login_password"))
  ) {
    const fallbackPayload = { ...insertPayload };
    delete fallbackPayload.role;
    delete fallbackPayload.login_password;
    const retryRes = await supabase
      .from("execom_members")
      .insert([fallbackPayload])
      .select()
      .single();
    member = retryRes.data;
    insertError = retryRes.error;
  }

  if (insertError) throw insertError;

  // 3. Mark application as accepted
  await updateExecomApplicationStatus(application.id, "accepted");

  await logActivity(
    `Promoted applicant to ExeCom: ${application.full_name}`,
    "execom_members",
    member.id,
    { role: application.desired_role }
  );

  return member as ExecomMember;
}

export async function deleteExecomApplication(id: string): Promise<void> {
  // Delete from execom_applications
  await supabase
    .from("execom_applications")
    .delete()
    .eq("id", id);

  // Also delete from member_applications
  try {
    await supabase
      .from("member_applications")
      .delete()
      .eq("id", id);
  } catch {
    // Non-critical
  }

  await logActivity("Deleted Execom Application", "execom_applications", id);
}


// ----------------------------------------------------------------------------
// 12. PROVISION EXECOM CREDENTIALS
// ----------------------------------------------------------------------------
export async function provisionExecomCredentials(params: {
  execomId?: string;
  fullName: string;
  email: string;
  password: string;
  role: AdminRole;
}): Promise<{ success: boolean; message: string; userId?: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const normalizedEmail = credNormalizeEmail(cleanEmail);

  // 1. Instantly register dynamically assigned credentials (synchronous & persistent)
  saveAssignedCredential({
    execomId: params.execomId,
    fullName: params.fullName,
    email: cleanEmail,
    password: params.password,
    role: params.role,
  });

  if (!isSupabaseConfigured) {
    return {
      success: true,
      message: `Assigned credentials saved locally for ${cleanEmail} (${params.role}).`,
      userId: params.execomId,
    };
  }

  let provisionedUserId: string | undefined = undefined;

  // 2. Call save_execom_member_credentials stored procedure in Supabase
  if (params.execomId) {
    try {
      const { data: saveRes, error: saveErr } = await supabase.rpc(
        "save_execom_member_credentials",
        {
          p_execom_id: params.execomId,
          p_email: cleanEmail,
          p_password: params.password,
          p_role: params.role,
        }
      );

      if (!saveErr && saveRes?.success) {
        provisionedUserId = saveRes.user_id;
      } else if (saveErr) {
        console.warn("save_execom_member_credentials notice:", saveErr?.message);
      }
    } catch (rpcErr) {
      console.warn("RPC save_execom_member_credentials exception:", rpcErr);
    }
  }

  // 3. Directly update public.execom_members row to guarantee persistence in the database
  if (params.execomId) {
    const updatePayload: any = {
      email: cleanEmail,
      role: params.role,
      login_password: params.password,
    };
    if (provisionedUserId) {
      updatePayload.user_id = provisionedUserId;
    }

    try {
      const { error: updErr } = await supabase
        .from("execom_members")
        .update(updatePayload)
        .eq("id", params.execomId);

      if (updErr) {
        console.warn("Direct execom_members update error (retrying with email only):", updErr);
        await supabase
          .from("execom_members")
          .update({ email: cleanEmail, login_password: params.password })
          .eq("id", params.execomId);
      }
    } catch (e) {
      console.warn("Could not update execom_members:", e);
    }
  }

  // 4. Directly update public.user_roles row if user_id is known
  if (provisionedUserId) {
    try {
      await supabase.from("user_roles").delete().eq("user_id", provisionedUserId);
      await supabase.from("user_roles").insert([{ user_id: provisionedUserId, role: params.role }]);
    } catch (e) {
      console.warn("user_roles sync notice:", e);
    }
  }

  await logActivity(
    `Updated ExeCom Login Credentials: ${cleanEmail}`,
    "execom_members",
    params.execomId || null,
    { email: cleanEmail, role: params.role }
  );

  return {
    success: true,
    message: `Login key and credentials successfully synchronized in Supabase for ${cleanEmail} (${params.role}).`,
    userId: provisionedUserId || params.execomId,
  };
}


// ----------------------------------------------------------------------------
// 13. MEMBER APPLICATIONS MANAGEMENT
// ----------------------------------------------------------------------------
export async function submitMemberApplication(payload: {
  fullName: string;
  email: string;
  department: string;
  semester: string;
  githubUrl?: string;
  interest: string;
  notes?: string;
}): Promise<void> {
  const isOpen = await getMembershipOpenStatus();
  if (!isOpen) {
    throw new Error("Execom Membership Applications are currently closed.");
  }

  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }

  const cleanEmail = payload.email.trim().toLowerCase();

  // 1. Insert into member_applications
  const { error: memErr } = await supabase
    .from("member_applications")
    .insert([
      {
        full_name: payload.fullName,
        email: cleanEmail,
        department: payload.department,
        semester: payload.semester,
        github_url: payload.githubUrl || null,
        interest: payload.interest || "Web & Open Source",
        notes: payload.notes || null,
        status: "pending",
      },
    ]);

  if (memErr) throw memErr;

  // 2. Also mirror insert into execom_applications so administrators see it under Applied ExeCom List immediately
  try {
    await supabase.from("execom_applications").insert([
      {
        full_name: payload.fullName,
        email: cleanEmail,
        department: payload.department,
        semester: payload.semester,
        desired_role: payload.interest || "Core Team / General Member",
        github_url: payload.githubUrl || null,
        linkedin_url: null,
        statement_of_purpose:
          payload.notes ||
          `Applied via Execom Membership Interest Form (Area: ${payload.interest || "Open Source"})`,
        status: "pending",
      },
    ]);
  } catch (mirrorErr) {
    console.warn("Mirror insert to execom_applications non-critical notice:", mirrorErr);
  }
}

export async function getMemberApplications(
  statusFilter?: string
): Promise<MemberApplication[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase
    .from("member_applications")
    .select("*")
    .order("created_at", { ascending: false });

  if (statusFilter && statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.warn("Could not query member_applications:", error.message);
    return [];
  }

  return (data as MemberApplication[]) || [];
}

export async function approveMemberApplication(params: {
  applicationId: string;
  password: string;
  role: string;
  adminNotes?: string;
}): Promise<{
  success: boolean;
  message: string;
  email: string;
  fullName: string;
  role: string;
}> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }

  // 1. Try PostgreSQL stored procedure first
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      "admin_approve_member_application",
      {
        p_application_id: params.applicationId,
        p_password: params.password,
        p_role: params.role || "member",
        p_admin_notes: params.adminNotes || null,
      }
    );

    if (!rpcError && rpcData?.success) {
      return {
        success: true,
        message: rpcData.message || "Application approved and credentials provisioned.",
        email: rpcData.email,
        fullName: rpcData.full_name,
        role: rpcData.role,
      };
    }
  } catch (rpcErr) {
    console.warn("RPC admin_approve_member_application not found or failed, using client fallback:", rpcErr);
  }

  // 2. Client fallback
  const { data: app, error: appErr } = await supabase
    .from("member_applications")
    .select("*")
    .eq("id", params.applicationId)
    .single();

  if (appErr || !app) throw new Error("Application not found");

  const cleanEmail = app.email.trim().toLowerCase();

  // Sign up
  const { data: authData, error: authErr } = await supabase.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: {
      data: {
        full_name: app.full_name,
      },
    },
  });

  if (authErr && !authErr.message.toLowerCase().includes("already registered")) {
    throw authErr;
  }

  const userId = authData?.user?.id;

  if (userId) {
    // Create profile
    await supabase.from("profiles").upsert([
      {
        id: userId,
        email: cleanEmail,
        full_name: app.full_name,
        department: app.department,
        semester: app.semester,
        github_url: app.github_url || null,
        membership_status: "active",
      },
    ]);

    // Assign role
    await supabase.from("user_roles").upsert(
      [
        {
          user_id: userId,
          role: params.role || "member",
        },
      ],
      { onConflict: "user_id,role" }
    );
  }

  // Update application status to approved
  await supabase
    .from("member_applications")
    .update({
      status: "approved",
      admin_notes: params.adminNotes || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.applicationId);

  // Instantly save in assigned credentials registry
  saveAssignedCredential({
    fullName: app.full_name,
    email: cleanEmail,
    password: params.password,
    role: (params.role as AdminRole) || "viewer",
  });

  await logActivity(
    `Approved Member Application: ${cleanEmail}`,
    "member_applications",
    params.applicationId,
    { email: cleanEmail, role: params.role }
  );

  return {
    success: true,
    message: `Application approved and credentials granted for ${cleanEmail}.`,
    email: cleanEmail,
    fullName: app.full_name,
    role: params.role || "member",
  };
}

export async function updateMemberApplicationStatus(
  id: string,
  status: MemberApplicationStatus,
  adminNotes?: string
): Promise<void> {
  const updatePayload: Record<string, any> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (adminNotes !== undefined) {
    updatePayload.admin_notes = adminNotes;
  }

  const { error } = await supabase
    .from("member_applications")
    .update(updatePayload)
    .eq("id", id);

  if (error) throw error;
  await logActivity(`Updated Member Application Status: ${status}`, "member_applications", id);
}

export async function deleteMemberApplication(id: string): Promise<void> {
  const { error } = await supabase
    .from("member_applications")
    .delete()
    .eq("id", id);

  if (error) throw error;
  await logActivity("Deleted Member Application", "member_applications", id);
}
