"use client";

import { useRef, useState } from "react";
import { useT } from "./lang";

export type CardData = {
  name: string;
  membershipNo: string;
  photoUrl?: string; // access-checked /api/files URL
  qr?: string; // data URL of the QR (holds only the member's random token)
  phone?: string; // for "Share on WhatsApp" from the office
};

/** Card size: a real ID card (85.6 × 54 mm) drawn at 5 px per mm, exported at 3× for sharp printing. */
const W = 428;
const H = 270;

/** The one-sided membership card: society on top, photo, name, member ID and the QR. */
function Card({ d, cardRef }: { d: CardData; cardRef: React.RefObject<HTMLDivElement | null> }) {
  const { t } = useT();
  return (
    <div
      ref={cardRef}
      className="relative overflow-hidden rounded-[14px] bg-white text-ink shadow-xl ring-1 ring-sand-2"
      style={{ width: W, height: H, flex: "none" }}
    >
      <div className="flex items-center gap-2.5 bg-ink px-4 text-white" style={{ height: 52 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5" />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13px] font-extrabold">{t("society.short")}</div>
          <div className="truncate text-[10px] text-white/75">{t("society.sub")}</div>
        </div>
        <div className="ml-auto shrink-0 rounded-full bg-flame px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider">{t("card.title")}</div>
      </div>
      <div className="flex gap-3.5 p-4" style={{ height: H - 52 }}>
        {d.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.photoUrl} alt="" className="shrink-0 rounded-lg bg-sand object-cover" style={{ width: 112, height: 140 }} />
        ) : (
          <div className="shrink-0 rounded-lg bg-sand" style={{ width: 112, height: 140 }} />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="text-[17px] font-extrabold leading-snug">{d.name}</div>
          <div className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-muted">{t("card.memberId")}</div>
          <div className="font-mono text-[20px] font-bold leading-tight">{d.membershipNo}</div>
          <div className="mt-auto text-[10px] leading-snug text-muted">{t("card.hint")}</div>
        </div>
        <div className="flex shrink-0 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {d.qr && <img src={d.qr} alt="QR" style={{ width: 120, height: 120 }} />}
        </div>
      </div>
    </div>
  );
}

const fileName = (d: CardData) => `membership-card-${d.membershipNo.replace(/[^\w-]/g, "")}`;

/** Button that opens the card in a popup with PDF, image, WhatsApp and print. */
export function MemberCardButton({ data, label, className = "btn btn-ghost btn-sm" }: { data: CardData; label: string; className?: string }) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  async function render(kind: "png" | "jpeg"): Promise<string> {
    const { toJpeg, toPng } = await import("html-to-image");
    const node = card.current!;
    const make = kind === "png" ? toPng : toJpeg;
    const opts = { pixelRatio: 3, cacheBust: true, backgroundColor: "#ffffff", quality: 0.92 };
    try {
      return await make(node, opts);
    } catch {
      return await make(node, { ...opts, skipFonts: true }); // fonts are optional; never fail because of them
    }
  }
  const png = () => render("png");

  async function run(kind: string, fn: () => Promise<void>) {
    setBusy(kind);
    setMsg({});
    try {
      await fn();
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setMsg({ err: t("card.failed") });
    } finally {
      setBusy("");
    }
  }

  const download = (url: string, name: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
  };

  const onPdf = () =>
    run("pdf", async () => {
      // JPEG keeps the PDF small (about 150 KB) so it is easy to send on WhatsApp.
      const [{ jsPDF }, img] = await Promise.all([import("jspdf"), render("jpeg")]);
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: [85.6, 54], compress: true });
      pdf.addImage(img, "JPEG", 0, 0, 85.6, 54);
      pdf.save(`${fileName(data)}.pdf`);
    });

  const onImage = () => run("image", async () => download(await png(), `${fileName(data)}.png`));

  const onWhatsApp = () =>
    run("wa", async () => {
      const url = await png();
      const file = new File([await (await fetch(url)).blob()], `${fileName(data)}.png`, { type: "image/png" });
      const text = t("card.waText", { name: data.name, no: data.membershipNo });
      // Phones: the share sheet sends the image itself (pick WhatsApp there).
      // Computers have a share window too, but it rarely offers WhatsApp, so they use the chat link below.
      const phone = window.matchMedia("(pointer: coarse)").matches;
      if (phone && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return;
      }
      // Computers: WhatsApp links cannot carry an image, so download it and open the chat to attach it.
      download(url, file.name);
      const digits = (data.phone ?? "").replace(/\D/g, "");
      const to = digits.length === 10 ? `91${digits}` : digits.length === 12 && digits.startsWith("91") ? digits : "";
      window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      setMsg({ ok: t("card.waDesktop") });
    });

  const onPrint = () =>
    run("print", async () => {
      const url = await png();
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
      document.body.appendChild(frame);
      const doc = frame.contentDocument!;
      doc.open();
      doc.write(
        `<html><head><title>${fileName(data)}</title><style>@page{size:85.6mm 54mm;margin:0}html,body{margin:0}img{width:85.6mm;height:54mm;display:block}</style></head><body><img src="${url}"></body></html>`,
      );
      doc.close();
      await new Promise((r) => setTimeout(r, 300));
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
      setTimeout(() => frame.remove(), 60_000);
    });

  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog
        ref={dialog}
        className="card-dialog"
        aria-label={t("card.title")}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-sand px-5 py-3">
          <h2 className="text-lg font-bold">{t("card.title")}</h2>
          <button type="button" onClick={() => dialog.current?.close()} className="btn btn-ghost btn-sm" aria-label={t("card.close")}>
            ✕
          </button>
        </div>
        <div className="overflow-x-auto bg-cream px-5 py-6">
          <div className="mx-auto w-fit">
            <Card d={data} cardRef={card} />
          </div>
        </div>
        {!data.qr && <p className="alert alert-warn mx-5 mt-4">{t("card.noQr")}</p>}
        {msg.err && <p className="alert alert-error mx-5 mt-4">{msg.err}</p>}
        {msg.ok && <p className="alert alert-ok mx-5 mt-4">{msg.ok}</p>}
        <div className="flex flex-wrap gap-2 px-5 py-4">
          <button type="button" onClick={onPdf} disabled={!!busy || !data.qr} className="btn btn-primary btn-sm">
            {busy === "pdf" ? t("card.working") : t("card.pdf")}
          </button>
          <button type="button" onClick={onImage} disabled={!!busy || !data.qr} className="btn btn-ghost btn-sm">
            {busy === "image" ? t("card.working") : t("card.image")}
          </button>
          <button type="button" onClick={onWhatsApp} disabled={!!busy || !data.qr} className="btn btn-ghost btn-sm">
            {busy === "wa" ? t("card.working") : t("card.whatsapp")}
          </button>
          <button type="button" onClick={onPrint} disabled={!!busy || !data.qr} className="btn btn-ghost btn-sm">
            {busy === "print" ? t("card.working") : t("card.print")}
          </button>
        </div>
      </dialog>
    </>
  );
}
