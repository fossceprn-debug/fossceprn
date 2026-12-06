import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Award,
  Palette,
  RefreshCw,
  Loader2,
  Download,
  FolderArchive,
  Image as ImageIcon,
  FileText,
  Save,
  RotateCcw,
  Globe,
  EyeOff,
  Send,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Search,
  Users,
  Sparkles,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/authContext";
import {
  getEventRegistrations,
  updateEventAdmin,
  updateEventPublicRelease,
} from "@/lib/adminService";
import {
  CERTIFICATE_THEME_PRESETS,
  DEFAULT_CERTIFICATE_THEME,
  extractPublicReleaseConfig,
  type CertificateThemeConfig,
} from "@/lib/publicRelease";
import {
  generateAttendeeCertificate,
  generateAllCertificatesZip,
} from "@/lib/certificateGenerator";
import type { EventItem, EventRegistration } from "@/types";

interface CertificateEditorPanelProps {
  events: EventItem[];
  selectedEventId: string;
  onSelectEventId: (eventId: string) => void;
  onEventUpdated?: (updatedEvent: EventItem) => void;
  releaseMode?: "execom" | "admin";
}

export const CertificateEditorPanel: React.FC<CertificateEditorPanelProps> = ({
  events,
  selectedEventId,
  onSelectEventId,
  onEventUpdated,
  releaseMode = "execom",
}) => {
  const { user, isAdmin } = useAuth();
  const canPublishToPublic = releaseMode === "admin" && isAdmin;
  const actorName = user?.full_name || user?.email || "ExeCom Coordinator";

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const releaseConfig = useMemo(
    () => extractPublicReleaseConfig(selectedEvent),
    [selectedEvent]
  );

  const [theme, setTheme] = useState<CertificateThemeConfig>({ ...DEFAULT_CERTIFICATE_THEME });
  const [driveLinkInput, setDriveLinkInput] = useState("");
  const [updatingDriveLink, setUpdatingDriveLink] = useState(false);

  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [previewAttendeeId, setPreviewAttendeeId] = useState<string>("__sample__");
  const [previewPngUrl, setPreviewPngUrl] = useState<string>("");
  const [renderingPreview, setRenderingPreview] = useState(false);

  const [savingDesign, setSavingDesign] = useState(false);
  const [designState, setDesignState] = useState<"idle" | "unsaved" | "saving" | "saved">("idle");
  const isHydratingRef = useRef(true);
  const autoSaveTimerRef = useRef<number | null>(null);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<"pdf" | "png" | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState("");
  const [togglingRelease, setTogglingRelease] = useState(false);
  const [alert, setAlert] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadAttendees = async (evt: EventItem | null) => {
    if (!evt) {
      setRegistrations([]);
      return;
    }
    setLoadingRegs(true);
    try {
      const regs = await getEventRegistrations(evt.id);
      const present = regs.filter((r) => r.checked_in);
      setRegistrations(present);
      setPreviewAttendeeId(present[0]?.id || "__sample__");
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to load attendees." });
      setRegistrations([]);
    } finally {
      setLoadingRegs(false);
    }
  };

  useEffect(() => {
    isHydratingRef.current = true;
    setDesignState("idle");
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    if (selectedEvent) {
      const rel = extractPublicReleaseConfig(selectedEvent);
      setTheme({
        ...DEFAULT_CERTIFICATE_THEME,
        ...(rel.certificateTheme || {}),
      });
      setDriveLinkInput(selectedEvent.certificate_drive_link || "");
      loadAttendees(selectedEvent);
    } else {
      setTheme({ ...DEFAULT_CERTIFICATE_THEME });
      setDriveLinkInput("");
      setRegistrations([]);
    }

    window.setTimeout(() => {
      isHydratingRef.current = false;
    }, 60);
  }, [selectedEvent?.id]);

  const saveCertificateDesign = async (showBanner = false) => {
    if (!selectedEvent) return;
    setSavingDesign(true);
    setDesignState("saving");
    try {
      const updated = await updateEventPublicRelease(selectedEvent, {
        certificateTheme: theme,
      });
      onEventUpdated?.(updated);
      setDesignState("saved");
      if (showBanner) {
        setAlert({
          type: "success",
          text: "Certificate colors & typography settings saved!",
        });
      }
    } catch (err: any) {
      setDesignState("unsaved");
      if (showBanner) {
        setAlert({
          type: "error",
          text: err?.message || "Failed to save certificate design.",
        });
      }
    } finally {
      setSavingDesign(false);
    }
  };

  // Debounced auto-save when coordinator edits colors/text
  useEffect(() => {
    if (isHydratingRef.current || !selectedEvent) return;
    setDesignState("unsaved");
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      saveCertificateDesign(false);
    }, 800);
    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [theme]);

  const previewAttendee: EventRegistration = useMemo(() => {
    const matched = registrations.find((r) => r.id === previewAttendeeId);
    if (matched) return matched;
    return {
      id: "preview-sample-001",
      event_id: selectedEvent?.id || "sample-evt",
      full_name: "ANANDHA KRISHNAN S",
      email: "student@ceperumon.ac.in",
      phone: "",
      class_semester: "S5 CSE A",
      ticket_code: "CEPRN-2026-01",
      certificate_id: "CEPRN-CERT-SAMPLE01",
      checked_in: true,
      registration_status: "confirmed",
      created_at: new Date().toISOString(),
    };
  }, [registrations, previewAttendeeId, selectedEvent?.id]);

  // Live certificate preview generator (debounced)
  useEffect(() => {
    if (!selectedEvent) {
      setPreviewPngUrl("");
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setRenderingPreview(true);
      try {
        const previewEvent: EventItem = {
          ...selectedEvent,
          certificate_drive_link: "",
        };
        const res = await generateAttendeeCertificate({
          event: previewEvent,
          attendee: previewAttendee,
          themeOverride: theme,
        });
        if (!cancelled) {
          setPreviewPngUrl(res.pngDataUrl);
        }
      } catch (err) {
        console.warn("Preview render failed:", err);
      } finally {
        if (!cancelled) setRenderingPreview(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedEvent?.id, selectedEvent?.title, selectedEvent?.start_date, previewAttendee, theme]);

  const filteredAttendees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return registrations;
    return registrations.filter((r) => {
      const rollNo = String(r.responses?.["Roll No"] || r.responses?.roll_no || "").toLowerCase();
      return (
        r.full_name.toLowerCase().includes(q) ||
        (r.class_semester || "").toLowerCase().includes(q) ||
        (r.ticket_code || "").toLowerCase().includes(q) ||
        (r.certificate_id || "").toLowerCase().includes(q) ||
        rollNo.includes(q)
      );
    });
  }, [registrations, searchQuery]);

  const triggerDownload = (urlOrBlob: string | Blob, filename: string) => {
    const url = typeof urlOrBlob === "string" ? urlOrBlob : URL.createObjectURL(urlOrBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof urlOrBlob !== "string") {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const handleSaveDriveLink = async () => {
    if (!selectedEvent) return;
    setUpdatingDriveLink(true);
    setAlert(null);
    try {
      const updated = await updateEventAdmin(selectedEvent.id, {
        certificate_drive_link: driveLinkInput.trim(),
      });
      onEventUpdated?.(updated);
      setAlert({ type: "success", text: "Google Drive folder link saved!" });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to update Drive link." });
    } finally {
      setUpdatingDriveLink(false);
    }
  };

  const handleDownloadSingle = async (attendee: EventRegistration, format: "pdf" | "png") => {
    if (!selectedEvent) return;
    setDownloadingId(attendee.id);
    setDownloadingFormat(format);
    setAlert(null);
    try {
      const cert = await generateAttendeeCertificate({
        event: selectedEvent,
        attendee,
        themeOverride: theme,
      });
      if (format === "pdf") {
        triggerDownload(cert.pdfBlob, cert.filename);
      } else {
        triggerDownload(cert.pngDataUrl, cert.filename.replace(/\.pdf$/i, ".png"));
      }
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to generate certificate." });
    } finally {
      setDownloadingId(null);
      setDownloadingFormat(null);
    }
  };

  const handleDownloadSamplePdf = async () => {
    if (!selectedEvent) return;
    setDownloadingId("__sample__");
    setDownloadingFormat("pdf");
    try {
      const previewEvent: EventItem = {
        ...selectedEvent,
        certificate_drive_link: "",
      };
      const cert = await generateAttendeeCertificate({
        event: previewEvent,
        attendee: previewAttendee,
        themeOverride: theme,
      });
      triggerDownload(cert.pdfBlob, cert.filename);
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to generate sample PDF." });
    } finally {
      setDownloadingId(null);
      setDownloadingFormat(null);
    }
  };

  const handleDownloadAllZip = async () => {
    if (!selectedEvent || registrations.length === 0) return;
    setDownloadingZip(true);
    setZipProgress(`0/${registrations.length}`);
    setAlert(null);
    try {
      const eventWithTheme: EventItem = {
        ...selectedEvent,
        registration_questions: [
          ...(selectedEvent.registration_questions || []).filter(
            (q: any) => q?.id !== "__public_release__"
          ),
          {
            id: "__public_release__",
            label: "__public_release__",
            type: "text",
            required: false,
            help_text: JSON.stringify({
              ...releaseConfig,
              certificateTheme: theme,
            }),
          },
        ],
      };
      const { zipBlob, filename, count } = await generateAllCertificatesZip(
        eventWithTheme,
        registrations,
        (cur, tot) => setZipProgress(`${cur}/${tot}`)
      );
      triggerDownload(zipBlob, filename);
      setAlert({ type: "success", text: `Downloaded ${count} certificates in ${filename}.` });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to generate ZIP archive." });
    } finally {
      setDownloadingZip(false);
      setZipProgress("");
    }
  };

  const handleSubmitCertificatesToAdmin = async () => {
    if (!selectedEvent) return;
    setTogglingRelease(true);
    setAlert(null);
    try {
      const updated = await updateEventPublicRelease(selectedEvent, {
        certificateTheme: theme,
        certificatesSubmittedToAdmin: true,
        certificatesSubmittedAt: new Date().toISOString(),
        certificatesSubmittedBy: actorName,
      });
      onEventUpdated?.(updated);
      setDesignState("saved");
      setAlert({
        type: "success",
        text: "Certificate design & release submitted to Admin / Lead! Once approved in the Admin Panel, students can download them publicly.",
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to submit to Admin / Lead." });
    } finally {
      setTogglingRelease(false);
    }
  };

  const handleToggleCertificatesPublic = async (publish: boolean) => {
    if (!selectedEvent || !canPublishToPublic) return;
    setTogglingRelease(true);
    setAlert(null);
    try {
      const updated = await updateEventPublicRelease(selectedEvent, {
        certificateTheme: theme,
        certificatesPublished: publish,
        certificatesSubmittedToAdmin: false,
        certificatesPushedAt: publish ? new Date().toISOString() : releaseConfig.certificatesPushedAt,
        certificatesPushedBy: publish ? actorName : releaseConfig.certificatesPushedBy,
      });
      onEventUpdated?.(updated);
      setDesignState("saved");
      setAlert({
        type: "success",
        text: publish
          ? "Certificates pushed to Public View! Checked-in students can now download with this design."
          : "Certificates hidden from Public View.",
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to update public Certificates status." });
    } finally {
      setTogglingRelease(false);
    }
  };

  const updateThemeField = (field: keyof CertificateThemeConfig, value: string) => {
    setTheme((prev) => ({
      ...prev,
      presetId: field === "presetId" ? value : "custom",
      [field]: value,
    }));
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls Card */}
      <Card className="p-5 border border-slate-200 bg-white rounded-2xl shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Certificate Studio &amp; Color Editor</h2>
              <p className="text-xs text-slate-500">
                Customize certificate colors, preview live A4 PDF/PNG output, sync to Drive, and submit or publish.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedEventId}
              onChange={(e) => onSelectEventId(e.target.value)}
              className="h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white font-semibold max-w-[260px] sm:max-w-[320px] truncate"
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
              onClick={() => loadAttendees(selectedEvent)}
              disabled={loadingRegs || !selectedEvent}
              className="h-9 px-3 text-xs gap-1.5 border-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRegs ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => saveCertificateDesign(true)}
              disabled={savingDesign || !selectedEvent}
              className={`h-9 px-3 text-xs font-bold gap-1.5 ${
                designState === "saved"
                  ? "border-emerald-300 text-emerald-700 bg-emerald-50"
                  : designState === "unsaved"
                  ? "border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100"
                  : "border-slate-200 text-slate-700"
              }`}
            >
              {savingDesign ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {savingDesign ? "Saving..." : designState === "saved" ? "Saved" : "Save Design"}
              </span>
            </Button>
          </div>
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

        {/* Color Presets + Custom Pickers + Live Preview Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Customization Controls */}
          <div className="lg:col-span-5 space-y-5">
            {/* Theme Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Color Theme Presets</span>
                </label>
                <button
                  type="button"
                  onClick={() => setTheme({ ...DEFAULT_CERTIFICATE_THEME })}
                  className="text-[11px] font-semibold text-slate-500 hover:text-emerald-700 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Default</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CERTIFICATE_THEME_PRESETS.map((preset) => {
                  const active = theme.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setTheme({ ...DEFAULT_CERTIFICATE_THEME, ...preset.theme })}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-[11px] font-semibold transition-all ${
                        active
                          ? "border-emerald-500 bg-emerald-50/70 text-emerald-950 ring-1 ring-emerald-500"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-md shrink-0 border border-black/10"
                        style={{
                          background: `linear-gradient(135deg, ${preset.theme.primaryColor}, ${preset.theme.accentColor})`,
                        }}
                      />
                      <span className="truncate">{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Individual Color Pickers */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>Custom Certificate Colors</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: "primaryColor" as const, label: "Primary / Sidebar Start" },
                  { key: "darkColor" as const, label: "Dark Panel / Student Name" },
                  { key: "accentColor" as const, label: "Geometric Blocks / Underline" },
                  { key: "borderColor" as const, label: "Frame Border Line" },
                  { key: "paperBgColor" as const, label: "Paper Background" },
                ].map((item) => (
                  <div key={item.key} className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-700 block">
                      {item.label}
                    </label>
                    <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2 py-1">
                      <input
                        type="color"
                        value={theme[item.key] || "#00683B"}
                        onChange={(e) => updateThemeField(item.key, e.target.value)}
                        className="w-6 h-6 rounded border-0 cursor-pointer bg-transparent p-0 shrink-0"
                      />
                      <Input
                        value={theme[item.key] || ""}
                        onChange={(e) => updateThemeField(item.key, e.target.value)}
                        className="h-7 border-0 shadow-none px-1 text-[11px] font-mono uppercase focus-visible:ring-0"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Editable Heading Text */}
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700">Certificate Title</label>
                <Input
                  value={theme.titleText || ""}
                  onChange={(e) => updateThemeField("titleText", e.target.value)}
                  placeholder="CERTIFICATE OF PARTICIPATION"
                  className="h-9 text-xs rounded-xl border-slate-200"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700">Subtitle Line</label>
                <Input
                  value={theme.subtitleText || ""}
                  onChange={(e) => updateThemeField("subtitleText", e.target.value)}
                  placeholder="THIS CERTIFICATE IS PROUDLY PRESENTED TO"
                  className="h-9 text-xs rounded-xl border-slate-200"
                />
              </div>
            </div>

            {/* Google Drive Folder Sync */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
                <span>Coordinator Google Drive Link</span>
                {selectedEvent?.certificate_drive_link && (
                  <a
                    href={selectedEvent.certificate_drive_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-emerald-600 hover:underline inline-flex items-center gap-1 font-semibold"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Folder</span>
                  </a>
                )}
              </label>
              <div className="flex items-center gap-2">
                <Input
                  value={driveLinkInput}
                  onChange={(e) => setDriveLinkInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="h-9 text-xs rounded-xl border-slate-200"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    !selectedEvent ||
                    updatingDriveLink ||
                    driveLinkInput.trim() === (selectedEvent.certificate_drive_link || "")
                  }
                  onClick={handleSaveDriveLink}
                  className="h-9 px-3 text-xs font-bold bg-slate-900 text-white rounded-xl shrink-0"
                >
                  {updatingDriveLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Save"}
                </Button>
              </div>
            </div>
          </div>

          {/* Right: Live Preview */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">Live A4 Certificate Preview</span>
                {renderingPreview && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {registrations.length > 0 && (
                  <select
                    value={previewAttendeeId}
                    onChange={(e) => setPreviewAttendeeId(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-[11px] font-semibold bg-white text-slate-700 max-w-[190px] truncate"
                  >
                    {registrations.map((r) => (
                      <option key={r.id} value={r.id}>
                        Preview: {r.full_name}
                      </option>
                    ))}
                  </select>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!selectedEvent || downloadingId === "__sample__"}
                  onClick={handleDownloadSamplePdf}
                  className="h-8 px-2.5 text-xs font-semibold gap-1 border-slate-200"
                >
                  {downloadingId === "__sample__" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>Sample PDF</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  disabled={registrations.length === 0 || downloadingZip}
                  onClick={handleDownloadAllZip}
                  className="h-8 px-3 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {downloadingZip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FolderArchive className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {downloadingZip
                      ? `ZIP ${zipProgress}`
                      : `Download All ZIP (${registrations.length})`}
                  </span>
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-100 p-2.5 sm:p-4 flex items-center justify-center min-h-[300px] overflow-hidden">
              {previewPngUrl ? (
                <img
                  src={previewPngUrl}
                  alt="Live Certificate Preview"
                  className="w-full h-auto rounded-lg shadow-md border border-slate-200/80"
                />
              ) : (
                <div className="text-center text-xs text-slate-400 space-y-2 py-12">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-600" />
                  <p>Rendering certificate preview...</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Approval / Public Release Footer */}
        {selectedEvent && (
          <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/80 -mx-5 -mb-5 px-5 py-3.5 rounded-b-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-700">
                {canPublishToPublic ? "Public Portal Release:" : "Admin / Lead Approval:"}
              </span>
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
                  ? "Certificates: Live on Public"
                  : releaseConfig.certificatesSubmittedToAdmin
                  ? "Certificates: Submitted to Admin/Lead"
                  : "Certificates: Draft / Not Submitted"}
              </Badge>
            </div>

            {canPublishToPublic ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  disabled={togglingRelease}
                  onClick={() => handleToggleCertificatesPublic(!releaseConfig.certificatesPublished)}
                  className={`h-8 px-3.5 text-xs font-bold gap-1.5 ${
                    releaseConfig.certificatesPublished
                      ? "bg-rose-600 hover:bg-rose-700 text-white"
                      : "bg-slate-900 hover:bg-slate-800 text-white"
                  }`}
                >
                  {togglingRelease ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : releaseConfig.certificatesPublished ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Globe className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {releaseConfig.certificatesPublished
                      ? "Hide Public Certificates"
                      : "Push Certificates to Public View"}
                  </span>
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    togglingRelease ||
                    (releaseConfig.certificatesPublished && !releaseConfig.certificatesSubmittedToAdmin)
                  }
                  onClick={handleSubmitCertificatesToAdmin}
                  className="h-8 px-3.5 text-xs font-bold gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
                >
                  {togglingRelease ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {releaseConfig.certificatesPublished
                      ? "Certificates Live on Public"
                      : releaseConfig.certificatesSubmittedToAdmin
                      ? "Update Submission for Admin / Lead"
                      : "Submit Certificates to Admin / Lead"}
                  </span>
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Attended Participants Individual Certificate Downloads */}
      <Card className="p-5 border border-slate-200 bg-white rounded-2xl shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Checked-In Participants ({registrations.length})
            </h3>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, roll no, ticket..."
              className="pl-8 h-9 text-xs rounded-xl border-slate-200"
            />
          </div>
        </div>

        {loadingRegs ? (
          <div className="py-10 text-center text-xs text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-emerald-600" />
            <span>Loading checked-in attendees...</span>
          </div>
        ) : filteredAttendees.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No attendance-marked participants found for this event.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Class</th>
                  <th className="py-2.5 px-3">Certificate ID</th>
                  <th className="py-2.5 px-3 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAttendees.map((reg) => {
                  const certId =
                    reg.certificate_id ||
                    `CEPRN-CERT-${(reg.ticket_code || reg.id.substring(0, 8)).toUpperCase()}`;
                  const busyPdf = downloadingId === reg.id && downloadingFormat === "pdf";
                  const busyPng = downloadingId === reg.id && downloadingFormat === "png";
                  return (
                    <tr key={reg.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{reg.full_name}</div>
                        <div className="text-[11px] text-slate-400">{reg.email}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 font-medium">
                        {reg.class_semester || "—"}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                        {certId}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyPng}
                            onClick={() => handleDownloadSingle(reg, "png")}
                            className="h-7 px-2 text-[11px] font-semibold gap-1 border-slate-200"
                          >
                            {busyPng ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <ImageIcon className="w-3 h-3" />
                            )}
                            <span>PNG</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyPdf}
                            onClick={() => handleDownloadSingle(reg, "pdf")}
                            className="h-7 px-2.5 text-[11px] font-bold gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            {busyPdf ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>PDF</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
export default CertificateEditorPanel;

