import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  FileText,
  Download,
  RefreshCw,
  Loader2,
  Printer,
  Eye,
  UserMinus,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  FolderArchive,
  Clock,
  Calendar,
  BookOpen,
  Users,
  UserPlus,
  Plus,
  X,
  Globe,
  EyeOff,
  Award,
  Send,
  Save,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { getEventRegistrations, updateEventPublicRelease } from "@/lib/adminService";
import { extractPublicReleaseConfig } from "@/lib/publicRelease";
import {
  DUTY_LEAVE_DEPARTMENTS,
  DUTY_LEAVE_SEMESTERS,
  ROWS_PER_FORM,
  parseStudentFromRegistration,
  groupDutyLeaveStudents,
  formatDutyLeaveDate,
  buildDateSubjectPeriodText,
  generateDutyLeaveGroupPdfBlob,
  generateDutyLeaveCombinedPdfBlob,
  generateDutyLeaveZip,
  buildDutyLeaveHtmlDocument,
  type DutyLeaveStudent,
  type DutyLeaveGroup,
  type DutyLeaveFormConfig,
} from "@/lib/dutyLeaveGenerator";
import type { EventItem } from "@/types";

interface DutyLeaveGeneratorPanelProps {
  events: EventItem[];
  selectedEventId: string;
  onSelectEventId: (eventId: string) => void;
  onEventUpdated?: (updatedEvent: EventItem) => void;
  releaseMode?: "execom" | "admin";
}

const PERIOD_PRESETS = [
  { label: "Full Day (P1–P7)", value: "Period 1–7" },
  { label: "Forenoon (P1–P4)", value: "Period 1–4" },
  { label: "Afternoon (P5–P7)", value: "Period 5–7" },
  { label: "P1–P2", value: "Period 1–2" },
  { label: "P3–P4", value: "Period 3–4" },
  { label: "P5–P6", value: "Period 5–6" },
];

export const DutyLeaveGeneratorPanel: React.FC<DutyLeaveGeneratorPanelProps> = ({
  events,
  selectedEventId,
  onSelectEventId,
  onEventUpdated,
  releaseMode = "execom",
}) => {
  const { user, isAdmin } = useAuth();
  const canPublishToPublic = releaseMode === "admin" && isAdmin;
  const submittedByName = user?.full_name || user?.email || "ExeCom Coordinator";
  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const releaseConfig = useMemo(
    () => extractPublicReleaseConfig(selectedEvent),
    [selectedEvent]
  );

  const [loading, setLoading] = useState(false);
  const [totalRegistered, setTotalRegistered] = useState(0);
  const [students, setStudents] = useState<DutyLeaveStudent[]>([]);

  // Form Metadata (auto-populated when event changes)
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [subject, setSubject] = useState("");
  const [period, setPeriod] = useState("");

  // Export, Publish & Preview States
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingCombined, setDownloadingCombined] = useState(false);
  const [downloadingGroupKey, setDownloadingGroupKey] = useState<string | null>(null);
  const [pushingPublic, setPushingPublic] = useState(false);
  const [togglingCertsPublic, setTogglingCertsPublic] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftState, setDraftState] = useState<"idle" | "unsaved" | "saving" | "saved">("idle");
  const isHydratingRef = useRef(true);
  const autoSaveTimerRef = useRef<number | null>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [previewTitle, setPreviewTitle] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  // Manual Student Addition States
  const [showAddForm, setShowAddForm] = useState(false);
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentDept, setNewStudentDept] = useState<string>("CSE");
  const [newStudentSem, setNewStudentSem] = useState<string>("S5");
  const [newStudentDiv, setNewStudentDiv] = useState<string>("A");
  const [newStudentRoll, setNewStudentRoll] = useState("");
  const [newStudentPeriodOverride, setNewStudentPeriodOverride] = useState("");

  const loadAttendedStudents = async (evt: EventItem | null, preserveManual = false) => {
    if (!evt) {
      setStudents([]);
      setTotalRegistered(0);
      return;
    }
    setLoading(true);
    setAlert(null);
    try {
      const regs = await getEventRegistrations(evt.id);
      setTotalRegistered(regs.length);
      const attended = regs.filter((r) => r.checked_in).map(parseStudentFromRegistration);
      const snap = extractPublicReleaseConfig(evt).dutyLeaveSnapshot;

      if (preserveManual) {
        setStudents((prev) => {
          const prevMap = new Map(prev.map((s) => [s.registrationId, s]));
          const mergedAttended = attended.map((a) => prevMap.get(a.registrationId) || a);
          const manuals = prev.filter((s) => s.registrationId.startsWith("manual_"));
          return [...mergedAttended, ...manuals];
        });
      } else if (snap && Array.isArray(snap.students) && snap.students.length > 0) {
        // Hydrate from previously saved/pushed coordinator snapshot + include any newly checked-in attendees
        const snapMap = new Map(snap.students.map((s) => [s.registrationId, s]));
        const mergedAttended = attended.map((a) => snapMap.get(a.registrationId) || a);
        const snapManuals = snap.students.filter((s) => s.registrationId.startsWith("manual_"));
        setStudents([...mergedAttended, ...snapManuals]);
      } else {
        setStudents(attended);
      }
    } catch (err: any) {
      console.error("Failed to load attendees for duty leave:", err);
      setAlert({ type: "error", text: err?.message || "Failed to load event attendees." });
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        isHydratingRef.current = false;
      }, 50);
    }
  };

  // Auto-populate form fields & attended students whenever selected event changes
  useEffect(() => {
    isHydratingRef.current = true;
    setDraftState("idle");
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    if (selectedEvent) {
      const snap = extractPublicReleaseConfig(selectedEvent).dutyLeaveSnapshot;
      setEventTitle(snap?.eventTitle || selectedEvent.title || "");
      setEventDate(snap?.eventDate || formatDutyLeaveDate(selectedEvent.start_date));
      setSubject(snap?.subject || "");
      setPeriod(snap?.period || "");
      loadAttendedStudents(selectedEvent);
    } else {
      setEventTitle("");
      setEventDate("");
      setSubject("");
      setPeriod("");
      setStudents([]);
      setTotalRegistered(0);
      isHydratingRef.current = false;
    }
  }, [selectedEvent?.id]);

  // Persist edited Duty Leave fields & student edits cleanly (explicit + debounced auto-save)
  const saveDutyLeaveEdits = async (showBanner = false) => {
    if (!selectedEvent) return;
    setSavingDraft(true);
    setDraftState("saving");
    try {
      const updated = await updateEventPublicRelease(selectedEvent, {
        dutyLeaveSnapshot: {
          eventTitle: eventTitle.trim() || selectedEvent.title || "FOSS Event",
          eventDate,
          subject,
          period,
          students,
          pushedAt: new Date().toISOString(),
          pushedBy: submittedByName,
        },
      });
      onEventUpdated?.(updated);
      setDraftState("saved");
      if (showBanner) {
        setAlert({
          type: "success",
          text: "All Duty Leave edits (details & student list) have been saved.",
        });
      }
    } catch (err: any) {
      setDraftState("unsaved");
      if (showBanner) {
        setAlert({
          type: "error",
          text: err?.message || "Failed to save Duty Leave edits.",
        });
      }
    } finally {
      setSavingDraft(false);
    }
  };

  useEffect(() => {
    if (isHydratingRef.current || !selectedEvent || loading) return;
    setDraftState("unsaved");
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      saveDutyLeaveEdits(false);
    }, 800);
    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [eventTitle, eventDate, subject, period, students]);

  const config: DutyLeaveFormConfig = useMemo(
    () => ({
      eventTitle: eventTitle.trim() || selectedEvent?.title || "FOSS Event",
      eventDate,
      subject,
      period,
    }),
    [eventTitle, eventDate, subject, period, selectedEvent?.title]
  );

  const groups = useMemo(
    () => groupDutyLeaveStudents(students, config.eventTitle),
    [students, config.eventTitle]
  );

  const includedStudents = useMemo(() => students.filter((s) => s.included), [students]);
  const removedStudents = useMemo(() => students.filter((s) => !s.included), [students]);

  const unassignedCount = useMemo(
    () =>
      includedStudents.filter(
        (s) => s.department === "Unassigned" || s.semester === "Unassigned"
      ).length,
    [includedStudents]
  );

  const updateStudentField = (
    registrationId: string,
    field: keyof DutyLeaveStudent,
    value: string | boolean
  ) => {
    setStudents((prev) =>
      prev.map((s) => (s.registrationId === registrationId ? { ...s, [field]: value } : s))
    );
  };

  const handleRestoreAll = () => {
    setStudents((prev) => prev.map((s) => ({ ...s, included: true })));
  };

  const handleAddManualStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newStudentName.trim();
    if (!cleanName) {
      setAlert({ type: "error", text: "Please enter the student's name before adding." });
      return;
    }
    const cleanDept = newStudentDept.trim().toUpperCase() || "Unassigned";
    const cleanSem = newStudentSem.trim().toUpperCase() || "Unassigned";
    const cleanDiv = newStudentDiv.trim().toUpperCase();
    const cleanRoll = newStudentRoll.trim();

    const newEntry: DutyLeaveStudent = {
      registrationId: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      email: "",
      department: cleanDept,
      semester: cleanSem,
      division: cleanDiv,
      rollNo: cleanRoll,
      rawClassSemester: "",
      customDateSubjectPeriod: newStudentPeriodOverride.trim() || undefined,
      included: true,
    };

    setStudents((prev) => [...prev, newEntry]);
    setNewStudentName("");
    setNewStudentRoll("");
    setNewStudentPeriodOverride("");
    setAlert({
      type: "success",
      text: `Added ${cleanName} to ${cleanSem} ${cleanDept}${cleanDiv ? ` ${cleanDiv}` : ""}.`,
    });
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const ensurePeriodProvided = (): boolean => {
    if (!period.trim()) {
      setAlert({
        type: "error",
        text: "Please specify the Period(s) before generating the duty leave form (e.g. Period 1–4 or Full Day).",
      });
      return false;
    }
    return true;
  };

  const handleDownloadGroupPdf = (group: DutyLeaveGroup) => {
    if (!ensurePeriodProvided()) return;
    setDownloadingGroupKey(group.key);
    setAlert(null);
    try {
      const blob = generateDutyLeaveGroupPdfBlob(group, config);
      triggerDownload(blob, group.pdfFilename);
      setAlert({
        type: "success",
        text: `Downloaded ${group.pdfFilename} (${group.students.length} student${group.students.length === 1 ? "" : "s"}).`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to generate PDF." });
    } finally {
      setDownloadingGroupKey(null);
    }
  };

  const handleDownloadAllZip = async () => {
    if (groups.length === 0) return;
    if (!ensurePeriodProvided()) return;
    setDownloadingZip(true);
    setAlert(null);
    try {
      const { zipBlob, zipFilename, fileCount } = await generateDutyLeaveZip(groups, config);
      triggerDownload(zipBlob, zipFilename);
      setAlert({
        type: "success",
        text: `Downloaded ${zipFilename} with ${fileCount} separate PDF form${fileCount === 1 ? "" : "s"}.`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to create ZIP archive." });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadCombinedPdf = () => {
    if (groups.length === 0) return;
    if (!ensurePeriodProvided()) return;
    setDownloadingCombined(true);
    setAlert(null);
    try {
      const blob = generateDutyLeaveCombinedPdfBlob(groups, config);
      const safeEvt = (config.eventTitle || "Event").replace(/[<>:"/\\|?*]+/g, "").replace(/\s+/g, "_");
      triggerDownload(blob, `All_Duty_Leave_${safeEvt}.pdf`);
      setAlert({
        type: "success",
        text: `Downloaded combined PDF with ${groups.length} group section${groups.length === 1 ? "" : "s"}.`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to create combined PDF." });
    } finally {
      setDownloadingCombined(false);
    }
  };

  const handlePreviewForms = (targetGroups: DutyLeaveGroup[], label: string) => {
    if (targetGroups.length === 0) return;
    if (!ensurePeriodProvided()) return;
    const html = buildDutyLeaveHtmlDocument(targetGroups, config);
    setPreviewTitle(label);
    setPreviewHtml(html);
    setPreviewOpen(true);
  };

  const handlePrintInNewWindow = (targetGroups: DutyLeaveGroup[]) => {
    if (targetGroups.length === 0) return;
    if (!ensurePeriodProvided()) return;
    const html = buildDutyLeaveHtmlDocument(targetGroups, config);
    const win = window.open("", "_blank");
    if (!win) {
      setAlert({
        type: "error",
        text: "Popup blocked — please allow popups or use Preview Form / Download PDF.",
      });
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleSubmitDutyLeaveToAdmin = async () => {
    if (!selectedEvent) return;
    if (!ensurePeriodProvided()) return;
    if (includedStudents.length === 0) {
      setAlert({
        type: "error",
        text: "Add or mark at least one student Present before submitting Duty Leave to Admin / Lead.",
      });
      return;
    }
    setPushingPublic(true);
    setAlert(null);
    try {
      const now = new Date().toISOString();
      const updated = await updateEventPublicRelease(selectedEvent, {
        dutyLeaveSubmittedToAdmin: true,
        dutyLeaveSubmittedAt: now,
        dutyLeaveSubmittedBy: submittedByName,
        dutyLeaveSnapshot: {
          eventTitle: config.eventTitle,
          eventDate: config.eventDate,
          subject: config.subject,
          period: config.period,
          students: includedStudents,
          pushedAt: now,
          pushedBy: submittedByName,
        },
      });
      onEventUpdated?.(updated);
      setAlert({
        type: "success",
        text: "Duty Leave submitted to Admin / Lead! Once approved in the Admin Panel, it will appear on the public Duty Leave page.",
      });
    } catch (err: any) {
      setAlert({
        type: "error",
        text: err?.message || "Failed to submit Duty Leave to Admin / Lead.",
      });
    } finally {
      setPushingPublic(false);
    }
  };

  const handleSubmitCertificatesToAdmin = async () => {
    if (!selectedEvent) return;
    setTogglingCertsPublic(true);
    setAlert(null);
    try {
      const updated = await updateEventPublicRelease(selectedEvent, {
        certificatesSubmittedToAdmin: true,
        certificatesSubmittedAt: new Date().toISOString(),
        certificatesSubmittedBy: submittedByName,
      });
      onEventUpdated?.(updated);
      setAlert({
        type: "success",
        text: "Certificates submitted to Admin / Lead! Once approved in the Admin Panel, participants can download them publicly.",
      });
    } catch (err: any) {
      setAlert({
        type: "error",
        text: err?.message || "Failed to submit Certificates to Admin / Lead.",
      });
    } finally {
      setTogglingCertsPublic(false);
    }
  };

  const handlePushDutyLeaveToPublic = async (publish: boolean) => {
    if (!selectedEvent || !canPublishToPublic) return;
    if (publish && !ensurePeriodProvided()) return;
    if (publish && includedStudents.length === 0) {
      setAlert({
        type: "error",
        text: "Add or mark at least one student Present before pushing Duty Leave to public view.",
      });
      return;
    }
    setPushingPublic(true);
    setAlert(null);
    try {
      const updated = await updateEventPublicRelease(selectedEvent, {
        dutyLeavePublished: publish,
        dutyLeaveSubmittedToAdmin: false,
        dutyLeaveSnapshot: publish
          ? {
              eventTitle: config.eventTitle,
              eventDate: config.eventDate,
              subject: config.subject,
              period: config.period,
              students: includedStudents,
              pushedAt: new Date().toISOString(),
              pushedBy: submittedByName,
            }
          : releaseConfig.dutyLeaveSnapshot || null,
      });
      onEventUpdated?.(updated);
      setAlert({
        type: "success",
        text: publish
          ? "Duty Leave pushed to Public View! Students can now download the approved locked forms."
          : "Duty Leave hidden from Public View.",
      });
    } catch (err: any) {
      setAlert({
        type: "error",
        text: err?.message || "Failed to update public Duty Leave status.",
      });
    } finally {
      setPushingPublic(false);
    }
  };

  const handleToggleCertificatesPublic = async (publish: boolean) => {
    if (!selectedEvent || !canPublishToPublic) return;
    setTogglingCertsPublic(true);
    setAlert(null);
    try {
      const updated = await updateEventPublicRelease(selectedEvent, {
        certificatesPublished: publish,
        certificatesSubmittedToAdmin: false,
        certificatesPushedAt: publish ? new Date().toISOString() : releaseConfig.certificatesPushedAt,
        certificatesPushedBy: publish ? submittedByName : releaseConfig.certificatesPushedBy,
      });
      onEventUpdated?.(updated);
      setAlert({
        type: "success",
        text: publish
          ? "Certificates pushed to Public View! Attended students can now download their certificates."
          : "Certificates hidden from Public View.",
      });
    } catch (err: any) {
      setAlert({
        type: "error",
        text: err?.message || "Failed to update public Certificates status.",
      });
    } finally {
      setTogglingCertsPublic(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Config Card */}
      <Card className="p-5 border border-slate-200 bg-white rounded-2xl shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">CEP Duty Leave Generator</h2>
              <p className="text-xs text-slate-500">
                Auto-populates marked-present students, splits into Dept / Sem / Division sheets, and strikes out vacant rows.
              </p>
            </div>
          </div>

          {/* Event Selector & Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedEventId}
              onChange={(e) => onSelectEventId(e.target.value)}
              className="h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white font-semibold max-w-[280px] sm:max-w-[340px] truncate"
            >
              {events.length === 0 && <option value="">No events available</option>}
              {events.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {evt.title}
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="sm"
              onClick={() => loadAttendedStudents(selectedEvent, true)}
              disabled={loading || !selectedEvent}
              className="h-9 px-3 text-xs gap-1.5 border-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => saveDutyLeaveEdits(true)}
              disabled={savingDraft || !selectedEvent}
              className={`h-9 px-3 text-xs font-bold gap-1.5 ${
                draftState === "saved"
                  ? "border-emerald-300 text-emerald-700 bg-emerald-50"
                  : draftState === "unsaved"
                  ? "border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100"
                  : "border-slate-200 text-slate-700"
              }`}
              title="Save edits to event title, date, subject, period, and students"
            >
              {savingDraft ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {savingDraft
                  ? "Saving..."
                  : draftState === "saved"
                  ? "Saved"
                  : "Save Edits"}
              </span>
            </Button>

            <Button
              type="button"
              variant={showAddForm ? "default" : "outline"}
              size="sm"
              onClick={() => setShowAddForm((prev) => !prev)}
              disabled={!selectedEvent}
              className={`h-9 px-3 text-xs font-bold gap-1.5 ${
                showAddForm
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
              }`}
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>{showAddForm ? "Close Add Form" : "Add Student"}</span>
            </Button>
          </div>
        </div>

        {/* Form Details Prompt (Event Name, Date, Subject, Period) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
              <span>Nature of duty / Programme attended *</span>
            </label>
            <Input
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Event name (auto-filled)"
              className="h-9 text-xs rounded-xl border-slate-200 font-medium"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              <span>Date</span>
            </label>
            <Input
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="h-9 text-xs rounded-xl border-slate-200"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-slate-500" />
              <span>Subject (Optional)</span>
            </label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Lab / All"
              className="h-9 text-xs rounded-xl border-slate-200"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Period(s) *</span>
            </label>
            <Input
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                if (alert?.type === "error") setAlert(null);
              }}
              placeholder="e.g. Period 1–4 or Full Day"
              className={`h-9 text-xs rounded-xl font-semibold ${
                !period.trim()
                  ? "border-amber-400 bg-amber-50/40 focus-visible:ring-amber-500"
                  : "border-slate-200"
              }`}
            />
          </div>
        </div>

        {/* Quick Period Preset Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 mr-1">Quick Periods:</span>
          {PERIOD_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => {
                setPeriod(preset.value);
                if (alert?.type === "error") setAlert(null);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                period === preset.value
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Alert Banner */}
        {alert && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 ${
              alert.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {alert.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{alert.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setAlert(null)}
              className="text-[11px] underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Group Summary & Bulk Export Buttons */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="text-xs font-bold bg-slate-50 text-slate-700 border-slate-200">
              <Users className="w-3 h-3 mr-1 text-emerald-600" />
              {includedStudents.length} Eligible (of {totalRegistered} registered)
            </Badge>
            <Badge variant="outline" className="text-xs font-bold bg-emerald-50 text-emerald-800 border-emerald-200">
              {groups.length} Separate PDF{groups.length === 1 ? "" : "s"}
            </Badge>
            {groups.map((g) => (
              <span
                key={g.key}
                className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200"
              >
                {g.classLabel} ({g.students.length})
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={groups.length === 0}
              onClick={() => handlePreviewForms(groups, `All Forms (${groups.length} groups)`)}
              className="h-9 px-3 text-xs font-semibold gap-1.5 border-slate-200"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview All</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={groups.length === 0}
              onClick={() => handlePrintInNewWindow(groups)}
              className="h-9 px-3 text-xs font-semibold gap-1.5 border-slate-200"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print All</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={groups.length === 0 || downloadingCombined}
              onClick={handleDownloadCombinedPdf}
              className="h-9 px-3 text-xs font-semibold gap-1.5 border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-100/60"
            >
              {downloadingCombined ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Combined PDF</span>
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={groups.length === 0 || downloadingZip}
              onClick={handleDownloadAllZip}
              className="h-9 px-4 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
            >
              {downloadingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderArchive className="w-3.5 h-3.5" />
              )}
              <span>Download All PDFs (ZIP)</span>
            </Button>
          </div>
        </div>

        {/* Approval & Public Release Controls */}
        {selectedEvent && (
          <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/80 -mx-5 -mb-5 px-5 py-3.5 rounded-b-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-700">
                {canPublishToPublic ? "Public Portal Release:" : "Admin / Lead Approval:"}
              </span>
              <Badge
                className={
                  releaseConfig.dutyLeavePublished
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300 text-[11px] font-bold"
                    : releaseConfig.dutyLeaveSubmittedToAdmin
                    ? "bg-amber-100 text-amber-800 border-amber-300 text-[11px] font-bold"
                    : "bg-slate-200/80 text-slate-700 border-slate-300 text-[11px] font-semibold"
                }
              >
                {releaseConfig.dutyLeavePublished
                  ? releaseConfig.dutyLeaveSubmittedToAdmin
                    ? "Duty Leave: Live (Update Pending Lead)"
                    : "Duty Leave: Live on Public"
                  : releaseConfig.dutyLeaveSubmittedToAdmin
                  ? "Duty Leave: Submitted to Admin/Lead"
                  : "Duty Leave: Not Submitted"}
              </Badge>
              <Badge
                className={
                  releaseConfig.certificatesPublished
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300 text-[11px] font-bold"
                    : releaseConfig.certificatesSubmittedToAdmin
                    ? "bg-amber-100 text-amber-800 border-amber-300 text-[11px] font-bold"
                    : "bg-slate-200/80 text-slate-700 border-slate-300 text-[11px] font-semibold"
                }
              >
                {releaseConfig.certificatesPublished
                  ? releaseConfig.certificatesSubmittedToAdmin
                    ? "Certs: Live (Re-submitted to Lead)"
                    : "Certificates: Live on Public"
                  : releaseConfig.certificatesSubmittedToAdmin
                  ? "Certificates: Submitted to Admin/Lead"
                  : "Certificates: Not Submitted"}
              </Badge>
            </div>

            {canPublishToPublic ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {releaseConfig.dutyLeavePublished && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pushingPublic}
                    onClick={() => handlePushDutyLeaveToPublic(false)}
                    className="h-8 px-2.5 text-xs font-semibold gap-1 border-rose-200 text-rose-700 bg-white hover:bg-rose-50"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Hide Duty Leave</span>
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  disabled={pushingPublic || groups.length === 0}
                  onClick={() => handlePushDutyLeaveToPublic(true)}
                  className="h-8 px-3.5 text-xs font-bold gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
                >
                  {pushingPublic ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Globe className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {releaseConfig.dutyLeavePublished
                      ? "Update Public Duty Leave"
                      : "Push Duty Leave to Public View"}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={togglingCertsPublic}
                  onClick={() => handleToggleCertificatesPublic(!releaseConfig.certificatesPublished)}
                  className={`h-8 px-3 text-xs font-bold gap-1.5 ${
                    releaseConfig.certificatesPublished
                      ? "border-rose-200 text-rose-700 bg-white hover:bg-rose-50"
                      : "border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                  }`}
                >
                  {togglingCertsPublic ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Award className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {releaseConfig.certificatesPublished
                      ? "Hide Public Certificates"
                      : "Push Certificates to Public"}
                  </span>
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  disabled={pushingPublic || groups.length === 0}
                  onClick={handleSubmitDutyLeaveToAdmin}
                  className="h-8 px-3.5 text-xs font-bold gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
                  title="Send Duty Leave sheet snapshot to Admin / Lead for approval before public release"
                >
                  {pushingPublic ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {releaseConfig.dutyLeaveSubmittedToAdmin
                      ? "Update Submission for Admin / Lead"
                      : "Push Duty Leave to Admin / Lead"}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={togglingCertsPublic || (releaseConfig.certificatesPublished && !releaseConfig.certificatesSubmittedToAdmin)}
                  onClick={handleSubmitCertificatesToAdmin}
                  className="h-8 px-3 text-xs font-bold gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-70"
                  title="Request Admin / Lead to release Certificates to Public View"
                >
                  {togglingCertsPublic ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Award className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {releaseConfig.certificatesPublished
                      ? "Certificates Live on Public"
                      : releaseConfig.certificatesSubmittedToAdmin
                      ? "Submitted Certs to Admin / Lead"
                      : "Submit Certificates to Admin / Lead"}
                  </span>
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Manual Add Additional Student Form */}
      {showAddForm && (
        <Card className="p-4 border border-emerald-200 bg-emerald-50/40 rounded-2xl shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-700" />
              <h3 className="text-xs font-bold text-slate-900">
                Add Additional Student to Duty Leave
              </h3>
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                (Volunteers, coordinators, or offline attendees)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddManualStudent} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3 space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Student Name *</label>
              <Input
                required
                value={newStudentName}
                onChange={(e) => setNewStudentName(e.target.value)}
                placeholder="Enter full name"
                className="h-9 text-xs bg-white rounded-xl border-slate-200"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Department *</label>
              <select
                value={DUTY_LEAVE_DEPARTMENTS.includes(newStudentDept as any) ? newStudentDept : "__custom__"}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__custom__") {
                    const custom = window.prompt("Enter Department code:", newStudentDept);
                    if (custom !== null && custom.trim()) {
                      setNewStudentDept(custom.trim().toUpperCase());
                    }
                  } else {
                    setNewStudentDept(val);
                  }
                }}
                className="h-9 w-full px-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-800"
              >
                {DUTY_LEAVE_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
                <option value="__custom__">
                  {DUTY_LEAVE_DEPARTMENTS.includes(newStudentDept as any) ? "Custom..." : newStudentDept}
                </option>
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Semester *</label>
              <select
                value={newStudentSem}
                onChange={(e) => setNewStudentSem(e.target.value)}
                className="h-9 w-full px-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-800"
              >
                {DUTY_LEAVE_SEMESTERS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-1 space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Division</label>
              <Input
                value={newStudentDiv}
                onChange={(e) => setNewStudentDiv(e.target.value.toUpperCase())}
                placeholder="A / B"
                maxLength={4}
                className="h-9 text-xs text-center font-semibold bg-white rounded-xl border-slate-200"
              />
            </div>

            <div className="sm:col-span-1 space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Roll No</label>
              <Input
                value={newStudentRoll}
                onChange={(e) => setNewStudentRoll(e.target.value)}
                placeholder="Roll"
                className="h-9 text-xs text-center font-mono bg-white rounded-xl border-slate-200"
              />
            </div>

            <div className="sm:col-span-3 flex items-center gap-2">
              <Button
                type="submit"
                size="sm"
                className="w-full h-9 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Name</span>
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Notice for Unassigned Department/Semester */}
      {unassignedCount > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">
              {unassignedCount} student{unassignedCount === 1 ? " has" : "s have"} missing Department or Semester details.
            </span>{" "}
            Select their Department (CSE, AI, ME, ECS, EC, EEE), Semester (S1–S8), Division, and Roll No. directly in the table below — they will automatically move into the right form.
          </div>
        </div>
      )}

      {/* Loading / Empty State */}
      {loading ? (
        <Card className="p-12 border border-slate-200 bg-white rounded-2xl text-center space-y-2">
          <Loader2 className="w-7 h-7 text-emerald-600 animate-spin mx-auto" />
          <p className="text-xs text-slate-500">Loading attended participants...</p>
        </Card>
      ) : includedStudents.length === 0 && removedStudents.length === 0 ? (
        <Card className="p-12 border border-slate-200 bg-white rounded-2xl text-center space-y-2">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">No Marked-Present Participants Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Duty leave forms are generated automatically from students whose attendance has been marked as{" "}
            <strong>Present</strong> via QR Scanner or Participants List ({totalRegistered} registered so far).
          </p>
          <div className="pt-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setShowAddForm(true)}
              className="h-8 px-3.5 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Student Manually</span>
            </Button>
          </div>
        </Card>
      ) : (
        /* Grouped Department + Semester + Division Cards */
        <div className="space-y-4">
          {groups.map((group) => {
            const pageCount = Math.ceil(group.students.length / ROWS_PER_FORM);
            const dspPreview = buildDateSubjectPeriodText(config);

            return (
              <Card
                key={group.key}
                className="border border-slate-200 bg-white rounded-2xl shadow-xs overflow-hidden"
              >
                {/* Group Card Header */}
                <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{group.classLabel}</span>
                    <Badge variant="outline" className="text-[11px] bg-white border-slate-200 text-slate-700 font-semibold">
                      {group.students.length} student{group.students.length === 1 ? "" : "s"} · {pageCount}{" "}
                      {pageCount === 1 ? "sheet" : "sheets"}
                    </Badge>
                    <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                      {group.pdfFilename}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePreviewForms([group], `${group.classLabel} — ${group.pdfFilename}`)}
                      className="h-8 px-2.5 text-xs font-semibold gap-1 border-slate-200 bg-white"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={downloadingGroupKey === group.key}
                      onClick={() => handleDownloadGroupPdf(group)}
                      className="h-8 px-3 text-xs font-bold gap-1 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                    >
                      {downloadingGroupKey === group.key ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Download PDF</span>
                    </Button>
                  </div>
                </div>

                {/* Editable Student Rows */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-white text-[10px] uppercase font-bold text-slate-500">
                        <th className="py-2.5 px-3 w-10 text-center">Sl.</th>
                        <th className="py-2.5 px-3 min-w-[170px]">Student Name</th>
                        <th className="py-2.5 px-2.5 w-28">Department</th>
                        <th className="py-2.5 px-2.5 w-24">Semester</th>
                        <th className="py-2.5 px-2.5 w-20">Division</th>
                        <th className="py-2.5 px-2.5 w-24">Roll No.</th>
                        <th className="py-2.5 px-3 min-w-[160px]">Date, Subject &amp; Period</th>
                        <th className="py-2.5 px-3 w-20 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.students.map((student, idx) => {
                        const isKnownDept = DUTY_LEAVE_DEPARTMENTS.includes(student.department as any);
                        return (
                          <tr key={student.registrationId} className="hover:bg-slate-50/60">
                            <td className="py-2 px-3 text-center font-semibold text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3">
                              <Input
                                value={student.name}
                                onChange={(e) =>
                                  updateStudentField(student.registrationId, "name", e.target.value)
                                }
                                className="h-8 text-xs font-semibold text-slate-900 border-slate-200 rounded-lg"
                              />
                              {student.rawClassSemester ? (
                                <span className="text-[10px] text-slate-400 block mt-0.5 truncate max-w-[200px]">
                                  Reg class: {student.rawClassSemester}
                                </span>
                              ) : student.registrationId.startsWith("manual_") ? (
                                <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5">
                                  Added manually
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2 px-2.5">
                              <select
                                value={isKnownDept ? student.department : "__custom__"}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === "__custom__") {
                                    const custom = window.prompt(
                                      "Enter Department code (e.g. CE, BT):",
                                      student.department === "Unassigned" ? "" : student.department
                                    );
                                    if (custom !== null && custom.trim()) {
                                      updateStudentField(
                                        student.registrationId,
                                        "department",
                                        custom.trim().toUpperCase()
                                      );
                                    }
                                  } else {
                                    updateStudentField(student.registrationId, "department", val);
                                  }
                                }}
                                className={`h-8 w-full px-2 rounded-lg border text-xs font-semibold bg-white ${
                                  student.department === "Unassigned"
                                    ? "border-amber-400 text-amber-800 bg-amber-50"
                                    : "border-slate-200 text-slate-800"
                                }`}
                              >
                                <option value="__custom__">
                                  {student.department === "Unassigned"
                                    ? "Unassigned (Custom...)"
                                    : isKnownDept
                                    ? "Custom..."
                                    : student.department}
                                </option>
                                {DUTY_LEAVE_DEPARTMENTS.map((dept) => (
                                  <option key={dept} value={dept}>
                                    {dept}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2.5">
                              <select
                                value={student.semester}
                                onChange={(e) =>
                                  updateStudentField(student.registrationId, "semester", e.target.value)
                                }
                                className={`h-8 w-full px-2 rounded-lg border text-xs font-semibold bg-white ${
                                  student.semester === "Unassigned"
                                    ? "border-amber-400 text-amber-800 bg-amber-50"
                                    : "border-slate-200 text-slate-800"
                                }`}
                              >
                                <option value="Unassigned">Select</option>
                                {DUTY_LEAVE_SEMESTERS.map((sem) => (
                                  <option key={sem} value={sem}>
                                    {sem}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2.5">
                              <Input
                                value={student.division}
                                onChange={(e) =>
                                  updateStudentField(
                                    student.registrationId,
                                    "division",
                                    e.target.value.toUpperCase()
                                  )
                                }
                                placeholder="e.g. A"
                                maxLength={4}
                                className="h-8 text-xs text-center font-semibold border-slate-200 rounded-lg"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              <Input
                                value={student.rollNo}
                                onChange={(e) =>
                                  updateStudentField(student.registrationId, "rollNo", e.target.value)
                                }
                                placeholder="Roll #"
                                className="h-8 text-xs text-center font-mono border-slate-200 rounded-lg"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <Input
                                value={student.customDateSubjectPeriod ?? ""}
                                onChange={(e) =>
                                  updateStudentField(
                                    student.registrationId,
                                    "customDateSubjectPeriod",
                                    e.target.value
                                  )
                                }
                                placeholder={dspPreview || "Enter Period above"}
                                className="h-8 text-xs border-slate-200 rounded-lg"
                              />
                            </td>
                            <td className="py-2 px-3 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  updateStudentField(student.registrationId, "included", false)
                                }
                                className="h-8 px-2 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                title="Remove student from duty leave"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Removed / Excluded Names Tray */}
      {removedStudents.length > 0 && (
        <Card className="p-4 border border-slate-200 bg-slate-50/70 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Removed from Duty Leave ({removedStudents.length})
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRestoreAll}
              className="h-7 px-2.5 text-xs font-semibold gap-1 border-slate-300 bg-white"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restore All</span>
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {removedStudents.map((s) => (
              <div
                key={s.registrationId}
                className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
              >
                <span className="font-medium">{s.name}</span>
                <button
                  type="button"
                  onClick={() => updateStudentField(s.registrationId, "included", true)}
                  className="text-emerald-700 font-bold hover:underline"
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Live Form Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl w-[95vw] h-[90vh] flex flex-col p-0 overflow-hidden bg-slate-100">
          <DialogHeader className="px-5 py-3.5 bg-white border-b border-slate-200 shrink-0 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-sm font-bold text-slate-900">
                Duty Leave Form Preview — {previewTitle}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Official A4 CEP Duty Leave layout with auto-struck vacant rows.
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-hidden">
            <iframe
              title="Duty Leave Form Preview"
              srcDoc={previewHtml}
              className="w-full h-full border-0 bg-slate-200"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DutyLeaveGeneratorPanel;

