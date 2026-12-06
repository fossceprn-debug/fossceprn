import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Inbox,
  FileText,
  Award,
  Calendar,
  UserCheck,
  Users,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Globe,
  XCircle,
  Clock,
  ArrowUpRight,
  AlertCircle,
  Palette,
} from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/authContext";
import {
  getAllEventsAdmin,
  updateEventPublicRelease,
  approveEventAdmin,
  getExecomApplications,
  getMemberApplications,
  getActivityLogs,
} from "@/lib/adminService";
import { extractPublicReleaseConfig } from "@/lib/publicRelease";
import { DutyLeaveGeneratorPanel } from "@/components/execom/DutyLeaveGeneratorPanel";
import { CertificateEditorPanel } from "@/components/execom/CertificateEditorPanel";
import { formatDate } from "@/lib/utils";
import type {
  EventItem,
  ExecomApplication,
  MemberApplication,
  ActivityLogItem,
} from "@/types";

export const AdminMessages: React.FC = () => {
  const { user } = useAuth();
  const approverName = user?.full_name || user?.email || "Admin / Lead";

  const [events, setEvents] = useState<EventItem[]>([]);
  const [execomApps, setExecomApps] = useState<ExecomApplication[]>([]);
  const [memberApps, setMemberApps] = useState<MemberApplication[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [reviewDutyLeaveEvent, setReviewDutyLeaveEvent] = useState<EventItem | null>(null);
  const [reviewCertEvent, setReviewCertEvent] = useState<EventItem | null>(null);

  const loadInbox = async () => {
    setLoading(true);
    try {
      const [evts, exApps, memApps, logs] = await Promise.all([
        getAllEventsAdmin("", "all").catch(() => []),
        getExecomApplications("pending").catch(() => []),
        getMemberApplications("pending").catch(() => []),
        getActivityLogs(12).catch(() => []),
      ]);
      setEvents(evts);
      setExecomApps(exApps);
      setMemberApps(memApps);
      setActivityLogs(logs);
    } catch (err) {
      console.error("Failed to load admin message panel:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInbox();
  }, []);

  const dutyLeaveRequests = useMemo(
    () =>
      events.filter((e) => extractPublicReleaseConfig(e).dutyLeaveSubmittedToAdmin),
    [events]
  );

  const certificateRequests = useMemo(
    () =>
      events.filter((e) => extractPublicReleaseConfig(e).certificatesSubmittedToAdmin),
    [events]
  );

  const eventApprovalRequests = useMemo(
    () => events.filter((e) => e.publication_status === "pending_approval"),
    [events]
  );

  const totalPendingCount =
    dutyLeaveRequests.length +
    certificateRequests.length +
    eventApprovalRequests.length +
    execomApps.length +
    memberApps.length;

  const handleQuickApproveDutyLeave = async (evt: EventItem) => {
    const rel = extractPublicReleaseConfig(evt);
    const snap = rel.dutyLeaveSnapshot;
    if (!snap || !snap.period || !snap.students || snap.students.filter((s) => s.included !== false).length === 0) {
      setReviewDutyLeaveEvent(evt);
      return;
    }
    setBusyKey(`dl-${evt.id}`);
    setAlert(null);
    try {
      const updated = await updateEventPublicRelease(evt, {
        dutyLeavePublished: true,
        dutyLeaveSubmittedToAdmin: false,
        dutyLeaveSnapshot: {
          ...snap,
          students: snap.students.filter((s) => s.included !== false),
          pushedAt: new Date().toISOString(),
          pushedBy: approverName,
        },
      });
      setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setAlert({
        type: "success",
        text: `Duty Leave for "${evt.title}" approved and pushed to Public View!`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to publish Duty Leave." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDismissDutyLeave = async (evt: EventItem) => {
    setBusyKey(`dl-dismiss-${evt.id}`);
    try {
      const updated = await updateEventPublicRelease(evt, {
        dutyLeaveSubmittedToAdmin: false,
      });
      setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setAlert({
        type: "success",
        text: `Returned Duty Leave submission for "${evt.title}" to coordinator draft.`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to dismiss request." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleApproveCertificates = async (evt: EventItem) => {
    setBusyKey(`cert-${evt.id}`);
    setAlert(null);
    try {
      const updated = await updateEventPublicRelease(evt, {
        certificatesPublished: true,
        certificatesSubmittedToAdmin: false,
        certificatesPushedAt: new Date().toISOString(),
        certificatesPushedBy: approverName,
      });
      setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setAlert({
        type: "success",
        text: `Certificates for "${evt.title}" approved and pushed to Public View!`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to push certificates." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDismissCertificates = async (evt: EventItem) => {
    setBusyKey(`cert-dismiss-${evt.id}`);
    try {
      const updated = await updateEventPublicRelease(evt, {
        certificatesSubmittedToAdmin: false,
      });
      setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setAlert({
        type: "success",
        text: `Returned Certificate submission for "${evt.title}" to coordinator draft.`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to dismiss request." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleApproveEventPublish = async (evt: EventItem) => {
    setBusyKey(`evt-${evt.id}`);
    setAlert(null);
    try {
      const updated = await approveEventAdmin(evt.id, approverName);
      setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setAlert({
        type: "success",
        text: `Event "${evt.title}" approved and published!`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to approve event." });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <AdminLayout
      title="Admin Message & Approval Panel"
      subtitle="All data and release requests pushed by ExeCom coordinators appear here for Lead / Admin action."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={loadInbox}
          disabled={loading}
          className="h-9 gap-1.5 text-xs font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Inbox</span>
        </Button>
      }
    >
      {/* Alert Banner */}
      {alert && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2 ${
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

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 border border-slate-200/80 bg-white rounded-2xl flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pending Duty Leaves
            </div>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {dutyLeaveRequests.length}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
        </Card>

        <Card className="p-4 border border-slate-200/80 bg-white rounded-2xl flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pending Certificates
            </div>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {certificateRequests.length}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Award className="w-4 h-4" />
          </div>
        </Card>

        <Card className="p-4 border border-slate-200/80 bg-white rounded-2xl flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Events to Publish
            </div>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {eventApprovalRequests.length}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Calendar className="w-4 h-4" />
          </div>
        </Card>

        <Card className="p-4 border border-slate-200/80 bg-white rounded-2xl flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Team &amp; Join Apps
            </div>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {execomApps.length + memberApps.length}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Users className="w-4 h-4" />
          </div>
        </Card>
      </div>

      {loading ? (
        <Card className="p-14 border border-slate-200 bg-white rounded-2xl text-center space-y-2">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-emerald-600" />
          <p className="text-xs text-slate-500">Checking incoming coordinator messages...</p>
        </Card>
      ) : totalPendingCount === 0 ? (
        <Card className="p-12 border border-slate-200 bg-white rounded-2xl text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">All Caught Up!</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            No pending Duty Leave submissions, Certificate releases, events, or applications require Lead approval right now.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* 1. Duty Leave Pushed by ExeCom */}
          {dutyLeaveRequests.map((evt) => {
            const rel = extractPublicReleaseConfig(evt);
            const snap = rel.dutyLeaveSnapshot;
            const eligibleCount = snap?.students
              ? snap.students.filter((s) => s.included !== false).length
              : 0;
            return (
              <Card
                key={`dl-${evt.id}`}
                className="p-4 sm:p-5 border border-amber-200 bg-white rounded-2xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] font-bold">
                      Duty Leave Pushed by ExeCom
                    </Badge>
                    {rel.dutyLeaveSubmittedAt && (
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(rel.dutyLeaveSubmittedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-900 truncate">{evt.title}</h4>
                  <p className="text-xs text-slate-600">
                    Submitted by{" "}
                    <strong className="text-slate-800">
                      {rel.dutyLeaveSubmittedBy || "ExeCom Coordinator"}
                    </strong>
                    {snap ? (
                      <>
                        {" "}
                        · Period: <strong>{snap.period || "Not set"}</strong> · Date:{" "}
                        <strong>{snap.eventDate || formatDate(evt.start_date)}</strong> ·{" "}
                        <strong>{eligibleCount} students</strong>
                      </>
                    ) : null}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setReviewDutyLeaveEvent(evt)}
                    className="h-9 px-3 text-xs font-bold gap-1.5 border-slate-300"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Review / Edit</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyKey === `dl-dismiss-${evt.id}`}
                    onClick={() => handleDismissDutyLeave(evt)}
                    className="h-9 px-3 text-xs font-semibold gap-1 border-rose-200 text-rose-700 hover:bg-rose-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Return Draft</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyKey === `dl-${evt.id}`}
                    onClick={() => handleQuickApproveDutyLeave(evt)}
                    className="h-9 px-3.5 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    {busyKey === `dl-${evt.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    <span>Approve &amp; Push to Public</span>
                  </Button>
                </div>
              </Card>
            );
          })}

          {/* 2. Certificates Pushed by ExeCom */}
          {certificateRequests.map((evt) => {
            const rel = extractPublicReleaseConfig(evt);
            const theme = rel.certificateTheme;
            return (
              <Card
                key={`cert-${evt.id}`}
                className="p-4 sm:p-5 border border-emerald-200 bg-white rounded-2xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-emerald-100 text-emerald-900 border-emerald-300 text-[10px] font-bold">
                      Certificates Pushed by ExeCom
                    </Badge>
                    {theme && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/10"
                          style={{ backgroundColor: theme.primaryColor }}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/10"
                          style={{ backgroundColor: theme.accentColor }}
                        />
                        <span>Custom Color Theme</span>
                      </span>
                    )}
                    {rel.certificatesSubmittedAt && (
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(rel.certificatesSubmittedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-900 truncate">{evt.title}</h4>
                  <p className="text-xs text-slate-600">
                    Submitted by{" "}
                    <strong className="text-slate-800">
                      {rel.certificatesSubmittedBy || "ExeCom Coordinator"}
                    </strong>{" "}
                    · Event Date: <strong>{formatDate(evt.start_date)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setReviewCertEvent(evt)}
                    className="h-9 px-3 text-xs font-bold gap-1.5 border-slate-300"
                  >
                    <Palette className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Preview / Edit Colors</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyKey === `cert-dismiss-${evt.id}`}
                    onClick={() => handleDismissCertificates(evt)}
                    className="h-9 px-3 text-xs font-semibold gap-1 border-rose-200 text-rose-700 hover:bg-rose-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Return Draft</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyKey === `cert-${evt.id}`}
                    onClick={() => handleApproveCertificates(evt)}
                    className="h-9 px-3.5 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    {busyKey === `cert-${evt.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    <span>Approve &amp; Push Certificates</span>
                  </Button>
                </div>
              </Card>
            );
          })}

          {/* 3. Pending Event Publications */}
          {eventApprovalRequests.map((evt) => (
            <Card
              key={`evt-${evt.id}`}
              className="p-4 sm:p-5 border border-indigo-200 bg-white rounded-2xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <Badge className="bg-indigo-100 text-indigo-900 border-indigo-300 text-[10px] font-bold">
                  New Event Pending Approval
                </Badge>
                <h4 className="text-sm font-extrabold text-slate-900 truncate">{evt.title}</h4>
                <p className="text-xs text-slate-600">
                  {formatDate(evt.start_date)} · {evt.venue}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button asChild variant="outline" size="sm" className="h-9 px-3 text-xs font-semibold gap-1">
                  <Link to="/admin/events">
                    <span>Open Events</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyKey === `evt-${evt.id}`}
                  onClick={() => handleApproveEventPublish(evt)}
                  className="h-9 px-3.5 text-xs font-bold gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {busyKey === `evt-${evt.id}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Approve &amp; Publish Event</span>
                </Button>
              </div>
            </Card>
          ))}

          {/* 4. ExeCom & Member Applications Links */}
          {(execomApps.length > 0 || memberApps.length > 0) && (
            <Card className="p-4 sm:p-5 border border-slate-200 bg-white rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-sm font-bold text-slate-900">
                    Pending Applications ({execomApps.length} ExeCom · {memberApps.length} Members)
                  </h4>
                </div>
                <p className="text-xs text-slate-500">
                  Review and onboard applicant records in ExeCom &amp; Members management.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {execomApps.length > 0 && (
                  <Button asChild size="sm" variant="outline" className="h-9 text-xs font-bold gap-1">
                    <Link to="/admin/execom?tab=applied">
                      <span>Review ExeCom ({execomApps.length})</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </Button>
                )}
                {memberApps.length > 0 && (
                  <Button asChild size="sm" variant="outline" className="h-9 text-xs font-bold gap-1">
                    <Link to="/admin/members">
                      <span>Review Members ({memberApps.length})</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </Button>
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Recent Admin & Coordinator Activity Feed */}
      {activityLogs.length > 0 && (
        <Card className="p-5 border border-slate-200/80 bg-white rounded-2xl space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Recent System Activity Feed
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {activityLogs.slice(0, 8).map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                <span className="font-semibold text-slate-800">{log.action}</span>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Dialog: Review & Approve Duty Leave */}
      <Dialog
        open={Boolean(reviewDutyLeaveEvent)}
        onOpenChange={(open) => !open && setReviewDutyLeaveEvent(null)}
      >
        <DialogContent className="max-w-5xl w-[95vw] max-h-[90vh] overflow-y-auto bg-slate-50 p-5 rounded-3xl">
          <DialogHeader className="pb-2">
            <DialogTitle className="text-base font-bold text-slate-900">
              Review Duty Leave Submission — {reviewDutyLeaveEvent?.title}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Inspect or edit coordinator entries and push approved Duty Leave to Public View.
            </DialogDescription>
          </DialogHeader>
          {reviewDutyLeaveEvent && (
            <DutyLeaveGeneratorPanel
              events={events}
              selectedEventId={reviewDutyLeaveEvent.id}
              releaseMode="admin"
              onSelectEventId={(id) => {
                const found = events.find((e) => e.id === id) || null;
                setReviewDutyLeaveEvent(found);
              }}
              onEventUpdated={(updated) => {
                setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
                setReviewDutyLeaveEvent(updated);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog: Review & Approve Certificates */}
      <Dialog
        open={Boolean(reviewCertEvent)}
        onOpenChange={(open) => !open && setReviewCertEvent(null)}
      >
        <DialogContent className="max-w-6xl w-[95vw] max-h-[90vh] overflow-y-auto bg-slate-50 p-5 rounded-3xl">
          <DialogHeader className="pb-2">
            <DialogTitle className="text-base font-bold text-slate-900">
              Review Certificate Design &amp; Public Release — {reviewCertEvent?.title}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Preview coordinator color customizations, adjust if needed, and push Certificates to Public View.
            </DialogDescription>
          </DialogHeader>
          {reviewCertEvent && (
            <CertificateEditorPanel
              events={events}
              selectedEventId={reviewCertEvent.id}
              releaseMode="admin"
              onSelectEventId={(id) => {
                const found = events.find((e) => e.id === id) || null;
                setReviewCertEvent(found);
              }}
              onEventUpdated={(updated) => {
                setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
                setReviewCertEvent(updated);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default AdminMessages;

