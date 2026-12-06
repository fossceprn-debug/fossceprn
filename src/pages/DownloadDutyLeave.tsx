import React, { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FileText,
  Download,
  Eye,
  Printer,
  FolderArchive,
  Calendar,
  Clock,
  BookOpen,
  Users,
  Award,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";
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
import { getPublishedEvents } from "@/lib/supabase";
import { getEventRegistrations } from "@/lib/adminService";
import { extractPublicReleaseConfig } from "@/lib/publicRelease";
import {
  ROWS_PER_FORM,
  parseStudentFromRegistration,
  groupDutyLeaveStudents,
  formatDutyLeaveDate,
  generateDutyLeaveGroupPdfBlob,
  generateDutyLeaveCombinedPdfBlob,
  generateDutyLeaveZip,
  buildDutyLeaveHtmlDocument,
  type DutyLeaveStudent,
  type DutyLeaveGroup,
  type DutyLeaveFormConfig,
} from "@/lib/dutyLeaveGenerator";
import { formatDate } from "@/lib/utils";
import type { EventItem } from "@/types";

export const DownloadDutyLeave: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialEventId = searchParams.get("event") || "";

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);

  const [loading, setLoading] = useState(false);
  const [students, setStudents] = useState<DutyLeaveStudent[]>([]);

  const [eventTitleOverride, setEventTitleOverride] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [subject, setSubject] = useState("");
  const [period, setPeriod] = useState("Period 1–7");

  const [deptFilter, setDeptFilter] = useState("ALL");
  const [semFilter, setSemFilter] = useState("ALL");

  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingCombined, setDownloadingCombined] = useState(false);
  const [downloadingGroupKey, setDownloadingGroupKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");

  useEffect(() => {
    let mounted = true;
    async function loadEvents() {
      setEventsLoading(true);
      try {
        const list = await getPublishedEvents();
        if (!mounted) return;
        const pushedOnly = list.filter(
          (evt) => extractPublicReleaseConfig(evt).dutyLeavePublished
        );
        const sorted = [...pushedOnly].sort(
          (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
        );
        setEvents(sorted);
        if (sorted.length > 0) {
          const matched = sorted.find((e) => e.id === initialEventId || e.slug === initialEventId);
          if (matched) {
            setSelectedEventId(matched.id);
          } else {
            setSelectedEventId(sorted[0].id);
          }
        } else {
          setSelectedEventId("");
        }
      } catch (err) {
        console.error("Error loading events for duty leave:", err);
      } finally {
        if (mounted) setEventsLoading(false);
      }
    }
    loadEvents();
    return () => {
      mounted = false;
    };
  }, []);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  useEffect(() => {
    if (!selectedEvent) {
      setStudents([]);
      setEventTitleOverride("");
      setEventDate("");
      setSubject("");
      setPeriod("Period 1–7");
      return;
    }

    const release = extractPublicReleaseConfig(selectedEvent);
    const snapshot = release.dutyLeaveSnapshot;

    setEventTitleOverride(snapshot?.eventTitle || selectedEvent.title);
    setEventDate(snapshot?.eventDate || formatDutyLeaveDate(selectedEvent.start_date));
    setSubject(snapshot?.subject || "");
    setPeriod(snapshot?.period || "Period 1–7");
    setDeptFilter("ALL");
    setSemFilter("ALL");

    if (snapshot?.students && snapshot.students.length > 0) {
      setStudents(snapshot.students.filter((s) => s.included !== false));
      setLoading(false);
      setErrorMsg("");
      return;
    }

    let mounted = true;
    async function loadAttendance() {
      setLoading(true);
      setErrorMsg("");
      try {
        const regs = await getEventRegistrations(selectedEvent!.id);
        if (mounted) {
          setStudents(regs.filter((r) => r.checked_in).map(parseStudentFromRegistration));
        }
      } catch (err: any) {
        if (mounted) {
          setErrorMsg(err?.message || "Failed to load attendance-marked students.");
          setStudents([]);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadAttendance();
    return () => {
      mounted = false;
    };
  }, [selectedEvent?.id]);

  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (eventId) next.set("event", eventId);
      else next.delete("event");
      return next;
    });
  };

  const config: DutyLeaveFormConfig = useMemo(
    () => ({
      eventTitle: eventTitleOverride || selectedEvent?.title || "FOSS Event",
      eventDate,
      subject,
      period: period.trim() || "Period 1–7",
    }),
    [eventTitleOverride, selectedEvent?.title, eventDate, subject, period]
  );

  const allGroups = useMemo(
    () => groupDutyLeaveStudents(students, config.eventTitle),
    [students, config.eventTitle]
  );

  const availableDepts = useMemo(
    () => Array.from(new Set(allGroups.map((g) => g.department))),
    [allGroups]
  );

  const availableSems = useMemo(
    () => Array.from(new Set(allGroups.map((g) => g.semester))),
    [allGroups]
  );

  const filteredGroups = useMemo(
    () =>
      allGroups.filter(
        (g) =>
          (deptFilter === "ALL" || g.department === deptFilter) &&
          (semFilter === "ALL" || g.semester === semFilter)
      ),
    [allGroups, deptFilter, semFilter]
  );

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

  const handleDownloadGroup = (group: DutyLeaveGroup) => {
    setDownloadingGroupKey(group.key);
    try {
      const blob = generateDutyLeaveGroupPdfBlob(group, config);
      triggerDownload(blob, group.pdfFilename);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to generate duty leave PDF.");
    } finally {
      setDownloadingGroupKey(null);
    }
  };

  const handleDownloadCombined = () => {
    if (filteredGroups.length === 0) return;
    setDownloadingCombined(true);
    try {
      const blob = generateDutyLeaveCombinedPdfBlob(filteredGroups, config);
      const safeEvt = (config.eventTitle || "Event").replace(/[<>:"/\\|?*]+/g, "").replace(/\s+/g, "_");
      triggerDownload(blob, `Duty_Leave_${safeEvt}.pdf`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to generate combined PDF.");
    } finally {
      setDownloadingCombined(false);
    }
  };

  const handleDownloadZip = async () => {
    if (filteredGroups.length === 0) return;
    setDownloadingZip(true);
    try {
      const { zipBlob, zipFilename } = await generateDutyLeaveZip(filteredGroups, config);
      triggerDownload(zipBlob, zipFilename);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to create ZIP archive.");
    } finally {
      setDownloadingZip(false);
    }
  };

  const handlePreview = (targetGroups: DutyLeaveGroup[], title: string) => {
    if (targetGroups.length === 0) return;
    setPreviewTitle(title);
    setPreviewHtml(buildDutyLeaveHtmlDocument(targetGroups, config));
    setPreviewOpen(true);
  };

  const handlePrint = (targetGroups: DutyLeaveGroup[]) => {
    if (targetGroups.length === 0) return;
    const win = window.open("", "_blank");
    if (!win) {
      setErrorMsg("Popup blocked — please allow popups or click Preview / Download PDF.");
      return;
    }
    win.document.open();
    win.document.write(buildDutyLeaveHtmlDocument(targetGroups, config));
    win.document.close();
  };

  return (
    <PageLayout>
      {/* Header Banner */}
      <section className="py-12 md:py-16 bg-foss-lightBg/80 border-b border-border">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 max-w-5xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-foss-green text-xs font-semibold uppercase tracking-wider border border-emerald-200">
                <FileText className="w-3.5 h-3.5" />
                <span>CEP Official Duty Leave Forms</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-foss-black tracking-tight">
                Download <span className="text-foss-green">Duty Leave</span>
              </h1>
              <p className="text-sm sm:text-base text-foss-gray max-w-2xl leading-relaxed">
                Select any event to download department-wise and semester-wise duty leave PDFs for attendance-marked students with vacant rows automatically struck out.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button asChild variant="outline" className="rounded-xl gap-2 border-emerald-300 text-emerald-800 bg-white hover:bg-emerald-50">
                <Link to={selectedEventId ? `/certificates?event=${selectedEventId}` : "/certificates"}>
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Download Certificates</span>
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-10 md:py-14 bg-white min-h-[500px]">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 max-w-5xl space-y-6">
          {/* Controls & Approved Duty Leave Details (Read-Only) */}
          <Card className="p-5 border border-border rounded-2xl bg-white shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-5 space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Select Published Event / Programme
                </label>
                {eventsLoading ? (
                  <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
                ) : (
                  <select
                    value={selectedEventId}
                    onChange={(e) => handleSelectEvent(e.target.value)}
                    disabled={events.length === 0}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {events.length === 0 && <option value="">No duty leaves pushed to public view</option>}
                    {events.map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        {evt.title} ({formatDate(evt.start_date)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {selectedEvent && (
                <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-emerald-600" />
                      <span>Approved Date</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                      {eventDate || "—"}
                    </div>
                  </div>

                  <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-600" />
                      <span>Approved Period</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                      {period || "Period 1–7"}
                    </div>
                  </div>

                  <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <BookOpen className="w-3 h-3 text-slate-500" />
                      <span>Subject</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                      {subject || "Not specified"}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Department & Semester Filters + Bulk Downloads */}
            <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">
                  <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                  {students.length} Eligible Students
                </Badge>

                {availableDepts.length > 0 && (
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700"
                  >
                    <option value="ALL">All Departments</option>
                    {availableDepts.map((d) => (
                      <option key={d} value={d}>
                        Dept: {d}
                      </option>
                    ))}
                  </select>
                )}

                {availableSems.length > 0 && (
                  <select
                    value={semFilter}
                    onChange={(e) => setSemFilter(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700"
                  >
                    <option value="ALL">All Semesters</option>
                    {availableSems.map((s) => (
                      <option key={s} value={s}>
                        Sem: {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={filteredGroups.length === 0}
                  onClick={() => handlePreview(filteredGroups, `Duty Leave Forms (${filteredGroups.length} sheets)`)}
                  className="h-9 px-3 text-xs font-semibold gap-1.5 border-slate-200"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview All</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={filteredGroups.length === 0}
                  onClick={() => handlePrint(filteredGroups)}
                  className="h-9 px-3 text-xs font-semibold gap-1.5 border-slate-200"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print All</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={filteredGroups.length === 0 || downloadingCombined}
                  onClick={handleDownloadCombined}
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
                  disabled={filteredGroups.length === 0 || downloadingZip}
                  onClick={handleDownloadZip}
                  className="h-9 px-4 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                >
                  {downloadingZip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FolderArchive className="w-3.5 h-3.5" />
                  )}
                  <span>Download All (ZIP)</span>
                </Button>
              </div>
            </div>
          </Card>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Grouped Sheets List */}
          {eventsLoading || loading ? (
            <Card className="p-14 border border-border rounded-2xl text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-600 mx-auto" />
              <p className="text-xs text-slate-500">Preparing duty leave sheets...</p>
            </Card>
          ) : events.length === 0 ? (
            <Card className="p-14 border border-border rounded-2xl text-center space-y-3 bg-foss-lightBg/30">
              <FileText className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                No Public Duty Leaves Available Yet
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Duty leave sheets only appear here after an event coordinator or admin verifies the list, sets the period, and pushes it to public view.
              </p>
            </Card>
          ) : filteredGroups.length === 0 ? (
            <Card className="p-14 border border-border rounded-2xl text-center space-y-3 bg-foss-lightBg/30">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                No Duty Leave Sheets Available
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                No students match the selected department or semester filter for this event.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredGroups.map((group) => {
                const pageCount = Math.ceil(group.students.length / ROWS_PER_FORM);
                return (
                  <Card
                    key={group.key}
                    className="border border-slate-200 bg-white rounded-2xl overflow-hidden shadow-xs"
                  >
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
                          onClick={() => handlePreview([group], `${group.classLabel} — ${group.pdfFilename}`)}
                          className="h-8 px-2.5 text-xs font-semibold gap-1 border-slate-200 bg-white"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          disabled={downloadingGroupKey === group.key}
                          onClick={() => handleDownloadGroup(group)}
                          className="h-8 px-3 text-xs font-bold gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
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

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-[10px] uppercase font-bold text-slate-500">
                            <th className="py-2 px-4 w-14">Sl.</th>
                            <th className="py-2 px-4">Student Name</th>
                            <th className="py-2 px-4">Class</th>
                            <th className="py-2 px-4">Roll No.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.students.map((student, idx) => (
                            <tr key={student.registrationId} className="hover:bg-slate-50/50">
                              <td className="py-2 px-4 font-semibold text-slate-500">{idx + 1}</td>
                              <td className="py-2 px-4 font-bold text-slate-900">{student.name}</td>
                              <td className="py-2 px-4 text-slate-700">{group.classLabel}</td>
                              <td className="py-2 px-4 font-mono text-slate-600">
                                {student.rollNo || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Preview Modal */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl w-[95vw] h-[90vh] flex flex-col p-0 overflow-hidden bg-slate-100">
          <DialogHeader className="px-5 py-3.5 bg-white border-b border-slate-200 shrink-0">
            <DialogTitle className="text-sm font-bold text-slate-900">
              Duty Leave Preview — {previewTitle}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Official A4 CEP Duty Leave layout with auto-struck vacant rows.
            </DialogDescription>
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
    </PageLayout>
  );
};

export default DownloadDutyLeave;

