import React, { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Award,
  Search,
  Download,
  FileText,
  Calendar,
  MapPin,
  Loader2,
  CheckCircle2,
  FolderArchive,
  Image as ImageIcon,
  Users,
  AlertCircle,
} from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { getPublishedEvents } from "@/lib/supabase";
import { getEventRegistrations } from "@/lib/adminService";
import { extractPublicReleaseConfig } from "@/lib/publicRelease";
import {
  generateAttendeeCertificate,
  generateAllCertificatesZip,
} from "@/lib/certificateGenerator";
import { formatDate } from "@/lib/utils";
import type { EventItem, EventRegistration } from "@/types";

export const DownloadCertificates: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialEventId = searchParams.get("event") || "";

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);

  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<"pdf" | "png" | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let mounted = true;
    async function loadEvents() {
      setEventsLoading(true);
      try {
        const list = await getPublishedEvents();
        if (!mounted) return;
        const pushedOnly = list.filter(
          (evt) => extractPublicReleaseConfig(evt).certificatesPublished
        );
        // Sort newest events first so recent workshops appear at the top
        const sorted = [...pushedOnly].sort(
          (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
        );
        setEvents(sorted);

        if (sorted.length > 0) {
          const validFromParam = sorted.find((e) => e.id === initialEventId || e.slug === initialEventId);
          setSelectedEventId(validFromParam ? validFromParam.id : sorted[0].id);
        } else {
          setSelectedEventId("");
        }
      } catch (err) {
        console.error("Error loading published events:", err);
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
    if (!selectedEventId) {
      setRegistrations([]);
      return;
    }
    let mounted = true;
    async function loadRegistrations() {
      setLoadingRegs(true);
      setErrorMsg("");
      try {
        const data = await getEventRegistrations(selectedEventId);
        if (mounted) {
          setRegistrations(data.filter((r) => r.checked_in));
        }
      } catch (err: any) {
        if (mounted) {
          setErrorMsg(err?.message || "Could not load approved participants.");
          setRegistrations([]);
        }
      } finally {
        if (mounted) setLoadingRegs(false);
      }
    }
    loadRegistrations();
    return () => {
      mounted = false;
    };
  }, [selectedEventId]);

  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setSearchQuery("");
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (eventId) next.set("event", eventId);
      else next.delete("event");
      return next;
    });
  };

  const filteredAttendees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return registrations;
    return registrations.filter((reg) => {
      const roll = String(reg.responses?.["Roll No"] || reg.responses?.roll_no || "").toLowerCase();
      return (
        reg.full_name.toLowerCase().includes(q) ||
        (reg.class_semester && reg.class_semester.toLowerCase().includes(q)) ||
        reg.ticket_code.toLowerCase().includes(q) ||
        (reg.certificate_id && reg.certificate_id.toLowerCase().includes(q)) ||
        reg.email.toLowerCase().includes(q) ||
        roll.includes(q)
      );
    });
  }, [registrations, searchQuery]);

  const handleDownloadCertificate = async (reg: EventRegistration, format: "pdf" | "png") => {
    if (!selectedEvent) return;
    setDownloadingId(reg.id);
    setDownloadingFormat(format);
    setErrorMsg("");
    try {
      const cert = await generateAttendeeCertificate({
        event: selectedEvent,
        attendee: reg,
      });
      const link = document.createElement("a");
      if (format === "pdf") {
        const url = URL.createObjectURL(cert.pdfBlob);
        link.href = url;
        link.download = cert.filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        link.href = cert.pngDataUrl;
        link.download = cert.filename.replace(/\.pdf$/i, ".png");
        link.click();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to generate certificate.");
    } finally {
      setDownloadingId(null);
      setDownloadingFormat(null);
    }
  };

  const handleDownloadAllZip = async () => {
    if (!selectedEvent || registrations.length === 0) return;
    setDownloadingZip(true);
    setZipProgress(`Preparing ${registrations.length} certificates...`);
    setErrorMsg("");
    try {
      const result = await generateAllCertificatesZip(
        selectedEvent,
        registrations,
        (cur, total, name) => setZipProgress(`Generating ${cur}/${total}: ${name}`)
      );
      const url = URL.createObjectURL(result.zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to bundle certificates ZIP.");
    } finally {
      setDownloadingZip(false);
      setZipProgress("");
    }
  };

  return (
    <PageLayout>
      {/* Header Banner */}
      <section className="py-12 md:py-16 bg-foss-lightBg/80 border-b border-border">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 max-w-5xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-foss-green text-xs font-semibold uppercase tracking-wider border border-emerald-200">
                <Award className="w-3.5 h-3.5" />
                <span>Verified Attendance Certificates</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-foss-black tracking-tight">
                Download <span className="text-foss-green">Certificates</span>
              </h1>
              <p className="text-sm sm:text-base text-foss-gray max-w-2xl leading-relaxed">
                Select an event to view all attendance-marked participants and download your approved FOSS CEPrn participation certificate in PDF or PNG format.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button asChild variant="outline" className="rounded-xl gap-2 border-emerald-300 text-emerald-800 bg-white hover:bg-emerald-50">
                <Link to={selectedEventId ? `/duty-leave?event=${selectedEventId}` : "/duty-leave"}>
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>Download Duty Leave</span>
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-10 md:py-14 bg-white min-h-[500px]">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 max-w-5xl space-y-6">
          {/* Event Selection & Search Bar */}
          <Card className="p-5 border border-border rounded-2xl bg-white shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-6 space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Select Event / Workshop
                </label>
                {eventsLoading ? (
                  <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
                ) : (
                  <select
                    value={selectedEventId}
                    onChange={(e) => handleSelectEvent(e.target.value)}
                    disabled={events.length === 0}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {events.length === 0 && <option value="">No certificates pushed to public view</option>}
                    {events.map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        {evt.title} ({formatDate(evt.start_date)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="md:col-span-6 space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Find Your Name / Roll No / Ticket Code
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student name, class (e.g. S5 CSE A), roll no..."
                    className="pl-9 h-10 rounded-xl border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            {selectedEvent && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    {formatDate(selectedEvent.start_date)}
                  </span>
                  {selectedEvent.venue && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {selectedEvent.venue}
                    </span>
                  )}
                  <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                    <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                    {registrations.length} Approved / Present
                  </Badge>
                </div>

                {registrations.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={downloadingZip}
                    onClick={handleDownloadAllZip}
                    className="h-8 px-3 text-xs font-bold gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                  >
                    {downloadingZip ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FolderArchive className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {downloadingZip ? zipProgress : `Download All (ZIP)`}
                    </span>
                  </Button>
                )}
              </div>
            )}
          </Card>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Attendees Certificates List */}
          {eventsLoading || loadingRegs ? (
            <Card className="p-14 border border-border rounded-2xl text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-600 mx-auto" />
              <p className="text-xs text-slate-500">Loading approved participants...</p>
            </Card>
          ) : events.length === 0 ? (
            <Card className="p-14 border border-border rounded-2xl text-center space-y-3 bg-foss-lightBg/30">
              <Award className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                No Certificates Published Yet
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Certificates appear here once an event coordinator or admin pushes them to public view.
              </p>
            </Card>
          ) : filteredAttendees.length === 0 ? (
            <Card className="p-14 border border-border rounded-2xl text-center space-y-3 bg-foss-lightBg/30">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                {registrations.length === 0
                  ? "No Approved Certificates Yet"
                  : "No Matching Participant Found"}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {registrations.length === 0
                  ? "Certificates appear automatically once coordinators mark participant attendance for this event."
                  : "Try searching with another spelling, class/branch, roll number, or ticket code."}
              </p>
              {searchQuery && (
                <Button variant="outline" size="sm" onClick={() => setSearchQuery("")}>
                  Clear Search
                </Button>
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAttendees.map((reg) => {
                const certId =
                  reg.certificate_id ||
                  `CEPRN-CERT-${(reg.ticket_code || reg.id.substring(0, 8)).toUpperCase()}`;
                const rollNo = reg.responses?.["Roll No"] || reg.responses?.roll_no || "";
                const isBusyPdf = downloadingId === reg.id && downloadingFormat === "pdf";
                const isBusyPng = downloadingId === reg.id && downloadingFormat === "png";

                return (
                  <Card
                    key={reg.id}
                    className="border border-slate-200 bg-white hover:border-emerald-300 transition-colors rounded-2xl"
                  >
                    <CardContent className="p-5 flex flex-col justify-between gap-4 h-full">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-bold text-slate-900 leading-snug">
                            {reg.full_name}
                          </h3>
                          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
                            Present
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          {reg.class_semester && (
                            <span className="font-semibold text-slate-700">{reg.class_semester}</span>
                          )}
                          {rollNo && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
                              Roll: {rollNo}
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] font-mono text-slate-400 pt-0.5">
                          ID: {certId}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={downloadingId === reg.id}
                          onClick={() => handleDownloadCertificate(reg, "pdf")}
                          className="flex-1 h-9 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                        >
                          {isBusyPdf ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>Download PDF</span>
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={downloadingId === reg.id}
                          onClick={() => handleDownloadCertificate(reg, "png")}
                          className="h-9 px-3 text-xs font-semibold gap-1.5 border-slate-200 rounded-xl"
                          title="Download Certificate as PNG Image"
                        >
                          {isBusyPng ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          <span>PNG</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </PageLayout>
  );
};

export default DownloadCertificates;

