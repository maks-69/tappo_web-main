"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useId,
  useLayoutEffect,
  createContext,
  useContext,
} from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createPortal } from "react-dom";
import { supabase } from "@/lib/supabaseClient";

import ReactCrop, {
  type Crop,
  type PixelCrop,
  centerCrop,
  makeAspectCrop,
} from "react-image-crop";

import "react-image-crop/dist/ReactCrop.css";

type BlockType = "button" | "text" | "image" | "divider" | "map";
type Align = "left" | "center" | "right";

type PageStyle = {
  titleStyle?: {
    fontFamily?: string;
    fontSize?: string;
    color?: string;
    align?: Align;
  };
  descriptionStyle?: {
    fontFamily?: string;
    fontSize?: string;
    color?: string;
    align?: Align;
  };
};

type Page = {
  id: string;
  title?: string | null;
  slug?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  description?: string | null;
  data?: PageStyle | null; // jsonb in pages1
};

type BlockRow = {
  id: string;
  page_id: string;
  type: string;
  title: string | null;
  value: string | null;
  position: number;
  created_at: string;
  data: any; // jsonb
};

type MediaKind = "avatar" | "banner";

type TabKey = "content" | "design" | "settings" | "section" | "modules" | "stats";

type PickerCtxValue = {
  openId: string | null;
  setOpenId: (id: string | null) => void;
};

const PickerCtx = createContext<PickerCtxValue | null>(null);

function cn(...x: Array<string | false | null | undefined>) {
  return x.filter(Boolean).join(" ");
}

/* ---------------- Data normalizers ---------------- */

function ensurePageData(p: Page | null): Page {
  const page = (p ?? ({} as any)) as Page;
  const d = (page.data ?? {}) as PageStyle;
  const titleStyle = d.titleStyle ?? {};
  const descriptionStyle = d.descriptionStyle ?? {};
  return {
    ...page,
    data: {
      titleStyle: {
        fontFamily: titleStyle.fontFamily ?? "Inter",
        fontSize: titleStyle.fontSize ?? "14px",
        color: titleStyle.color ?? "#6B7280",
        align: (titleStyle.align ?? "center") as Align,
      },
      descriptionStyle: {
        fontFamily: descriptionStyle.fontFamily ?? "Inter",
        fontSize: descriptionStyle.fontSize ?? "13px",
        color: descriptionStyle.color ?? "#6B7280",
        align: (descriptionStyle.align ?? "center") as Align,
      },
    },
  };
}

function ensureTextData(data: any) {
  const d = data ?? {};
  const style = d.style ?? {};
  return {
    text: typeof d.text === "string" ? d.text : (d.value ?? ""),
    style: {
      fontFamily: style.fontFamily ?? "Inter",
      fontSize: style.fontSize ?? "16px",
      color: style.color ?? "#111827",
      align: (style.align ?? "center") as Align,
    },
  };
}

type ButtonAnim =
  | "none"
  | "blink"
  | "ta_da"
  | "shake_x"
  | "shake_y"
  | "wobble"
  | "rubber"
  | "pulse"
  | "heartbeat"
  | "vibrate";

function ensureButtonData(data: any) {
  const d = data ?? {};
  const style = d.style ?? {};
  const border = style.border ?? {};
  const shadow = style.shadow ?? {};
  return {
    label: d.label ?? "Заголовок",
    subtitle: d.subtitle ?? "Подзаголовок",
    url: d.url ?? "https://example.com",
    icon: d.icon ?? "globe", // telegram | shield | user | globe | none
    style: {
      animation: (style.animation ?? "none") as ButtonAnim,
      titleColor: style.titleColor ?? "#FFFFFF",
      subtitleColor: style.subtitleColor ?? "rgba(255,255,255,0.75)",
      bgColor: style.bgColor ?? "#6B86FF",
      opacity: typeof style.opacity === "number" ? style.opacity : 0,
      radius: typeof style.radius === "number" ? style.radius : 14,

      border: {
        width: typeof border.width === "number" ? border.width : 0,
        color: border.color ?? "rgba(255,255,255,0)",
      },

      shadow: {
        enabled: !!shadow.enabled,
        x: typeof shadow.x === "number" ? shadow.x : 5,
        y: typeof shadow.y === "number" ? shadow.y : 5,
        blur: typeof shadow.blur === "number" ? shadow.blur : 17,
        spread: typeof shadow.spread === "number" ? shadow.spread : 0,
        color: shadow.color ?? "#000000",
        opacity: typeof shadow.opacity === "number" ? shadow.opacity : 52,
      },
    },
  };
}

/** ✅ image block now stores cropped output dimensions (w/h) to keep exact aspect */
function ensureImageData(data: any) {
  const d = data ?? {};
  return {
    url: d.url ?? "",
    w: typeof d.w === "number" ? d.w : null,
    h: typeof d.h === "number" ? d.h : null,
  };
}

function defaultData(type: BlockType) {
  switch (type) {
    case "text":
      return ensureTextData({ text: "", style: { align: "center" } });
    case "button":
      return ensureButtonData({
        label: "Заголовок",
        subtitle: "Подзаголовок",
        url: "https://example.com",
        icon: "globe",
      });
    case "image":
      return ensureImageData({ url: "", w: null, h: null });
    case "divider":
      return { kind: "line" };
    case "map":
      return { title: "Мы на карте", address: "Москва" };
    default:
      return {};
  }
}

/* ---------------- Canvas crop helpers ---------------- */

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

async function imageToCroppedBlob(
  img: HTMLImageElement,
  crop: PixelCrop,
  mime = "image/png",
  quality = 0.92
) {
  const canvas = document.createElement("canvas");
  const scaleX = img.naturalWidth / img.width;
  const scaleY = img.naturalHeight / img.height;

  canvas.width = Math.floor(crop.width * scaleX);
  canvas.height = Math.floor(crop.height * scaleY);

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2d context");

  ctx.drawImage(
    img,
    crop.x * scaleX,
    crop.y * scaleY,
    crop.width * scaleX,
    crop.height * scaleY,
    0,
    0,
    canvas.width,
    canvas.height
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to create blob"))),
      mime,
      quality
    );
  });
}

/** ✅ Returns blob + output size (w/h) so block can render exact aspectRatio */
async function imageToCroppedBlobWithSize(
  img: HTMLImageElement,
  crop: PixelCrop,
  mime = "image/png",
  quality = 0.92
) {
  const canvas = document.createElement("canvas");
  const scaleX = img.naturalWidth / img.width;
  const scaleY = img.naturalHeight / img.height;

  const outW = Math.floor(crop.width * scaleX);
  const outH = Math.floor(crop.height * scaleY);

  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2d context");

  ctx.drawImage(
    img,
    crop.x * scaleX,
    crop.y * scaleY,
    crop.width * scaleX,
    crop.height * scaleY,
    0,
    0,
    outW,
    outH
  );

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to create blob"))),
      mime,
      quality
    );
  });

  return { blob, w: outW, h: outH };
}

/* ---------------- Picker controller ---------------- */

function usePickerController() {
  const ctx = useContext(PickerCtx);
  if (!ctx) return { openId: null, setOpenId: () => {} } as PickerCtxValue;
  return ctx;
}

function usePickerProviderValue(): PickerCtxValue {
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenId(null);
    }
    function onDown() {
      setOpenId(null);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return { openId, setOpenId };
}

/* ---------------- Color/opacity helpers (shared) ---------------- */

function hexToRgba(hex: string, a: number) {
  const h = (hex ?? "").trim();
  if (h.startsWith("rgba") || h.startsWith("rgb")) return h;
  const clean = h.replace("#", "");
  if (clean.length !== 6) return `rgba(0,0,0,${a})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/** ✅ opacity применяется ТОЛЬКО к фону кнопки, а не ко всему контейнеру */
function applyOpacityToColor(color: string, opacity01: number) {
  const c = (color ?? "").trim();
  const a = clamp(opacity01, 0, 1);

  if (c.startsWith("rgba")) {
    const m = c.match(
      /^rgba\s*\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)\s*$/i
    );
    if (!m) return c;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    return `rgba(${r},${g},${b},${a})`;
  }

  if (c.startsWith("rgb")) {
    const m = c.match(
      /^rgb\s*\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)\s*$/i
    );
    if (!m) return c;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    return `rgba(${r},${g},${b},${a})`;
  }

  return hexToRgba(c, a);
}

/* ---------------- Main ---------------- */

export default function EditorPage() {
  const params = useParams();
  const rawId = (params as any)?.id as string | string[] | undefined;
  const pageId = Array.isArray(rawId) ? rawId[0] : rawId;
  const safePageId = typeof pageId === "string" ? pageId.trim() : "";

  const pickerCtxValue = usePickerProviderValue();

  const [page, setPage] = useState<Page | null>(null);
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = useMemo(
    () => blocks.find((b) => b.id === activeId) ?? null,
    [blocks, activeId]
  );

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [previewMode, setPreviewMode] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [pageOpen, setPageOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState<MediaKind | null>(null);

  const [shareOpen, setShareOpen] = useState(false);

  const phoneColRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!safePageId) return;
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safePageId]);

  // ✅ ESC exits preview (no buttons in preview)
  useEffect(() => {
    if (!previewMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewMode]);

  const sortedBlocks = useMemo(
    () => blocks.slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    [blocks]
  );

  async function loadAll() {
    setMsg(null);

    const p = await supabase
      .from("pages1")
      .select("id,title,slug,avatar_url,banner_url,description,data")
      .eq("id", safePageId)
      .maybeSingle();

    if (p.error) setMsg(p.error.message);
    setPage(ensurePageData((p.data as any) ?? null));

    const b = await supabase
      .from("taplink_blocks")
      .select("*")
      .eq("page_id", safePageId)
      .order("position", { ascending: true });

    if (b.error) setMsg(b.error.message);

    const rows = (b.data as any[]) ?? [];
    const normalized = rows.map((r) => {
      if (r.type === "text") return { ...r, data: ensureTextData(r.data) };
      if (r.type === "button") return { ...r, data: ensureButtonData(r.data) };
      if (r.type === "image") return { ...r, data: ensureImageData(r.data) };
      return r;
    });

    setBlocks(normalized);
    setActiveId(normalized?.[0]?.id ?? null);
  }

  async function addBlock(type: BlockType) {
    const pid = safePageId;

    if (!pid) {
      setMsg("Не удалось определить страницу (pageId). Перезагрузи страницу.");
      return;
    }

    setBusy(true);
    setMsg(null);

    const nextPos = blocks.length
      ? Math.max(...blocks.map((x) => x.position ?? 0)) + 1
      : 1;

    const res = await supabase
      .from("taplink_blocks")
      .insert({
        page_id: pid,
        type,
        title: type === "text" ? "Текст" : type === "button" ? "Ссылка" : type,
        value: "",
        position: nextPos,
        data: defaultData(type),
      })
      .select("*")
      .single();

    setBusy(false);
    if (res.error) return setMsg(res.error.message);

    const row = res.data as any as BlockRow;
    const normalized =
      row.type === "text"
        ? { ...row, data: ensureTextData(row.data) }
        : row.type === "button"
        ? { ...row, data: ensureButtonData(row.data) }
        : row.type === "image"
        ? { ...row, data: ensureImageData(row.data) }
        : row;

    setBlocks((p) =>
      [...p, normalized].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    );
    setActiveId(row.id);

    setAddOpen(false);
    setEditOpen(true);
  }

  async function deleteBlock(id: string) {
    setBusy(true);
    setMsg(null);
    const res = await supabase.from("taplink_blocks").delete().eq("id", id);
    setBusy(false);
    if (res.error) return setMsg(res.error.message);

    setBlocks((p) => p.filter((x) => x.id !== id));
    if (activeId === id) setActiveId(null);
    setEditOpen(false);
  }

  async function duplicateBlock(id: string) {
    const src = blocks.find((b) => b.id === id);
    if (!src || !safePageId) return;

    setBusy(true);
    setMsg(null);

    const nextPos = blocks.length
      ? Math.max(...blocks.map((x) => x.position ?? 0)) + 1
      : 1;

    const res = await supabase
      .from("taplink_blocks")
      .insert({
        page_id: safePageId,
        type: src.type ?? "text",
        title: src.title,
        value: src.value ?? "",
        position: nextPos,
        data: src.data ?? {},
      })
      .select("*")
      .single();

    setBusy(false);
    if (res.error) return setMsg(res.error.message);

    const row = res.data as any as BlockRow;
    setBlocks((p) =>
      [...p, row].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    );
  }

  async function updateActiveData(patch: any) {
    if (!active) return;

    const nextData = { ...(active.data ?? {}), ...patch };

    setBlocks((p) =>
      p.map((b) => (b.id === active.id ? { ...b, data: nextData } : b))
    );

    const res = await supabase
      .from("taplink_blocks")
      .update({ data: nextData })
      .eq("id", active.id);

    if (res.error) setMsg(res.error.message);
  }

  async function reorderByIds(nextIds: string[]) {
    const map = new Map<string, BlockRow>();
    blocks.forEach((b) => map.set(b.id, b));

    const nextBlocks: BlockRow[] = [];
    for (let i = 0; i < nextIds.length; i++) {
      const b = map.get(nextIds[i]);
      if (!b) continue;
      nextBlocks.push({ ...b, position: i + 1 });
    }

    setBlocks(nextBlocks);

    const ops = nextBlocks.map((b) =>
      supabase.from("taplink_blocks").update({ position: b.position }).eq("id", b.id)
    );

    const results = await Promise.all(ops);
    const err = results.find((r) => r.error)?.error;
    if (err) setMsg(err.message);
  }

  async function uploadToStorage(file: File, kind: "avatar" | "banner") {
    if (!safePageId) return;
    setBusy(true);
    setMsg(null);

    const ext = file.name.split(".").pop() || "png";
    const path = `${safePageId}/${kind}-${Date.now()}.${ext}`;

    const up = await supabase.storage.from("taplink-assets").upload(path, file, {
      cacheControl: "3600",
      upsert: true,
    });

    if (up.error) {
      setBusy(false);
      return setMsg(up.error.message);
    }

    const pub = supabase.storage.from("taplink-assets").getPublicUrl(path);
    const url = pub.data.publicUrl;

    const col = kind === "avatar" ? "avatar_url" : "banner_url";
    const upd = await supabase
      .from("pages1")
      .update({ [col]: url })
      .eq("id", safePageId)
      .select("id,avatar_url,banner_url")
      .single();

    setBusy(false);
    if (upd.error) return setMsg(upd.error.message);

    setPage((p) => ensurePageData({ ...(p as any), ...(upd.data as any) }));
  }

  async function setLinkImage(url: string, kind: "avatar" | "banner") {
    if (!safePageId) return;
    const col = kind === "avatar" ? "avatar_url" : "banner_url";
    const upd = await supabase
      .from("pages1")
      .update({ [col]: url ? url : null })
      .eq("id", safePageId)
      .select("id,avatar_url,banner_url")
      .single();

    if (upd.error) return setMsg(upd.error.message);
    setPage((p) => ensurePageData({ ...(p as any), ...(upd.data as any) }));
  }

  async function updatePage(patch: Partial<Page>) {
    if (!safePageId) return;
    setBusy(true);
    setMsg(null);

    const upd = await supabase
      .from("pages1")
      .update(patch as any)
      .eq("id", safePageId)
      .select("id,title,slug,avatar_url,banner_url,description,data")
      .single();

    setBusy(false);
    if (upd.error) return setMsg(upd.error.message);

    setPage(ensurePageData((upd.data as any) ?? null));
  }

  // ✅ FULLSCREEN PREVIEW OVERLAY (no scale, no buttons, no side menus)
  const PreviewOverlay = previewMode
    ? createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-[#F4F7FB] text-[#111827] overflow-auto"
          onClick={() => setPreviewMode(false)}
        >
          <div className="min-h-screen w-full flex items-start justify-center px-4 py-6">
            <div
              className="w-full max-w-[420px]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-[42px] border border-black/10 bg-[#0E1014] p-4 shadow-[0_20px_80px_rgba(0,0,0,0.22)]">
                <div className="relative overflow-hidden rounded-[34px] bg-[#F4F7FB] text-[#111827]">
                  <TaplinkPhonePreview
                    page={page}
                    blocks={sortedBlocks}
                    editable={false}
                    onSelectBlock={() => {}}
                    onReorder={() => {}}
                    onEditPage={() => {}}
                    onEditAvatar={() => {}}
                    onEditBanner={() => {}}
                  />
                </div>
              </div>

              <div className="mt-3 text-center text-xs text-black/40">
                ESC или клик по фону — выйти из предпросмотра
              </div>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      {/* ✅ When previewMode -> overlay covers everything */}
      {PreviewOverlay}

      {/* ✅ Editor UI hidden in preview */}
      {!previewMode && (
        <div className="min-h-screen bg-[#F4F7FB] text-[#111827]">
          {/* Top bar */}
          <div className="mx-auto max-w-6xl px-4 py-4">
            <div className="rounded-2xl border border-black/10 bg-white px-4 py-4 shadow-[0_10px_30px_rgba(0,0,0,0.06)]">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-black/50">Редактор</div>
                  <div className="truncate text-lg font-semibold">
                    {page?.title ?? "Tappo"}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-black/50">
                    {page?.slug ? (
                      <>
                        <span className="shrink-0">Публичная ссылка:</span>

                        <Link
                          className="underline underline-offset-2 hover:text-black"
                          href={`/p/${page.slug}`}
                          target="_blank"
                        >
                          /p/{page.slug}
                        </Link>

                        <button
                          type="button"
                          onClick={() => setShareOpen(true)}
                          className="rounded-lg border border-black/10 bg-black/[0.03] px-2.5 py-1 text-[11px] text-black/70 hover:bg-black/[0.06]"
                        >
                          Получить ссылку
                        </button>
                      </>
                    ) : (
                      "—"
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href="/dashboard"
                    className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
                  >
                    Назад
                  </Link>

                  <button
                    onClick={() => void loadAll()}
                    className="rounded-xl bg-[#2E9BFF] px-4 py-2 text-sm font-semibold text-white hover:brightness-110"
                    disabled={busy}
                  >
                    Обновить
                  </button>
                </div>
              </div>

              {msg && (
                <div className="mt-3 rounded-2xl border border-black/10 bg-[#FFF7ED] p-3 text-sm text-[#9A3412]">
                  {msg}
                </div>
              )}
            </div>
          </div>

          {/* Main area: phone */}
          <div className="mx-auto max-w-6xl px-4 pb-28">
            <div className="relative flex items-start justify-center">
              <div ref={phoneColRef} className="w-full max-w-[420px]">
                <div className="rounded-[28px] border border-black/10 bg-white p-4 shadow-[0_20px_60px_rgba(0,0,0,0.10)]">
                  <div className="rounded-[42px] border border-black/10 bg-[#0E1014] p-4 shadow-[0_20px_80px_rgba(0,0,0,0.25)]">
                    <div className="relative overflow-visible rounded-[34px] bg-[#F4F7FB] text-[#111827]">
                      <TaplinkPhonePreview
                        page={page}
                        blocks={sortedBlocks}
                        editable={true}
                        onSelectBlock={(id) => {
                          setActiveId(id);
                          setEditOpen(true);
                        }}
                        onReorder={(ids) => void reorderByIds(ids)}
                        onEditPage={() => setPageOpen(true)}
                        onEditAvatar={() => setMediaOpen("avatar")}
                        onEditBanner={() => setMediaOpen("banner")}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-black/10 bg-white px-4 py-3 text-[11px] text-black/50 shadow-[0_10px_30px_rgba(0,0,0,0.06)]">
                  Нажми на блок в телефоне — откроется окно редактирования.
                  <br />
                  Название/описание — кликом по ним. Аватар/баннер — кликом по картинке.
                </div>
              </div>
            </div>
          </div>

          {/* ✅ bottom bar ONLY in edit mode */}
          <FloatingActionBar
            busy={busy}
            anchorRef={phoneColRef}
            previewMode={previewMode}
            onTogglePreview={() => setPreviewMode(true)}
            onAdd={() => setAddOpen(true)}
            canAdd={!!safePageId}
          />

          {/* Add modal */}
          <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Новый блок">
            <div className="flex items-center gap-6 border-b border-black/10 px-5 pt-4">
              <div className="pb-3 text-xs font-semibold text-[#2E9BFF] border-b-2 border-[#2E9BFF]">
                СТАНДАРТНЫЕ БЛОКИ
              </div>
              <div className="pb-3 text-xs font-semibold text-black/40">ИЗ АРХИВА</div>
            </div>

            <div className="p-5">
              <div className="grid grid-cols-3 gap-3">
                <AddTile disabled={busy} title="Текст" icon="Aa" onClick={() => void addBlock("text")} />
                <AddTile disabled={busy} title="Ссылка" icon="⛓" onClick={() => void addBlock("button")} />
                <AddTile disabled={busy} title="Разделитель" icon="—" onClick={() => void addBlock("divider")} />
                <AddTile disabled={busy} title="Картинка" icon="🖼" onClick={() => void addBlock("image")} />
                <AddTile disabled={busy} title="Карта" icon="⌁" onClick={() => void addBlock("map")} />
                <AddTile disabled title="Видео" icon="▶" badge="pro" onClick={() => {}} />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-black/10 px-5 py-4">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
              >
                Закрыть
              </button>
            </div>
          </Modal>

          {/* Page modal */}
          <Modal open={pageOpen} onClose={() => setPageOpen(false)} title="Страница">
            <PickerCtx.Provider value={pickerCtxValue}>
              <PageEditTabs
                page={ensurePageData(page)}
                onLocalChange={(next) => setPage(ensurePageData(next))}
                onPersist={(patch) => void updatePage(patch)}
                onClose={() => setPageOpen(false)}
              />
            </PickerCtx.Provider>
          </Modal>

          {/* Media modal */}
          <MediaPickModal
            open={!!mediaOpen}
            kind={mediaOpen}
            busy={busy}
            currentUrl={
              mediaOpen === "avatar"
                ? page?.avatar_url ?? ""
                : mediaOpen === "banner"
                ? page?.banner_url ?? ""
                : ""
            }
            onClose={() => setMediaOpen(null)}
            onPickFile={(f, kind) => {
              void uploadToStorage(f, kind);
              setMediaOpen(null);
            }}
            onPickLink={(url, kind) => {
              void setLinkImage(url, kind);
              setMediaOpen(null);
            }}
          />

          {/* Edit modal */}
          <Modal
            open={editOpen && !!active}
            onClose={() => setEditOpen(false)}
            title={
              active?.type === "button"
                ? "Ссылка"
                : active?.type === "text"
                ? "Текст"
                : active?.type === "image"
                ? "Картинка"
                : "Блок"
            }
            rightSlot={
              active ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void duplicateBlock(active.id)}
                    className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-1.5 text-xs text-black/70 hover:bg-black/[0.06]"
                  >
                    Дублировать
                  </button>
                  <button
                    onClick={() => void deleteBlock(active.id)}
                    className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-1.5 text-xs text-black/70 hover:bg-black/[0.06]"
                  >
                    Удалить
                  </button>
                </div>
              ) : null
            }
          >
            {!active ? null : (
              <PickerCtx.Provider value={pickerCtxValue}>
                <TaplinkEditModalContent
                  pageId={safePageId}
                  block={active}
                  onChange={(patch) => void updateActiveData(patch)}
                  onReplaceBlockData={async (nextData) => {
                    if (!active) return;
                    setBlocks((p) =>
                      p.map((b) => (b.id === active.id ? { ...b, data: nextData } : b))
                    );
                    const res = await supabase
                      .from("taplink_blocks")
                      .update({ data: nextData })
                      .eq("id", active.id);
                    if (res.error) setMsg(res.error.message);
                  }}
                />
              </PickerCtx.Provider>
            )}
          </Modal>

          {/* Share modal */}
          <LinkShareModal
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            slug={page?.slug ?? null}
            pageId={safePageId}
          />

          {/* Global anim CSS */}
          <style jsx global>{`
            [class*="t-anim-"] {
              will-change: transform, filter;
              transform-origin: center;
              backface-visibility: hidden;
              transform: translateZ(0);
            }

            @keyframes tBlink {
              0% {
                filter: brightness(1);
              }
              50% {
                filter: brightness(1.08);
              }
              100% {
                filter: brightness(1);
              }
            }

            @keyframes tTada {
              0% {
                transform: scale(1) rotate(0deg);
              }
              12% {
                transform: scale(0.99) rotate(-0.4deg);
              }
              24% {
                transform: scale(1.01) rotate(0.4deg);
              }
              36% {
                transform: scale(1.015) rotate(-0.35deg);
              }
              48% {
                transform: scale(1.01) rotate(0.35deg);
              }
              60% {
                transform: scale(1.012) rotate(-0.25deg);
              }
              72% {
                transform: scale(1.008) rotate(0.25deg);
              }
              100% {
                transform: scale(1) rotate(0deg);
              }
            }

            @keyframes tVibrate {
              0% {
                transform: translate(0, 0);
              }
              20% {
                transform: translate(-0.6px, 0.6px);
              }
              40% {
                transform: translate(-0.6px, -0.6px);
              }
              60% {
                transform: translate(0.6px, 0.6px);
              }
              80% {
                transform: translate(0.6px, -0.6px);
              }
              100% {
                transform: translate(0, 0);
              }
            }

            @keyframes tShakeX {
              0% {
                transform: translateX(0);
              }
              20% {
                transform: translateX(-2px);
              }
              40% {
                transform: translateX(2px);
              }
              60% {
                transform: translateX(-1.2px);
              }
              80% {
                transform: translateX(1.2px);
              }
              100% {
                transform: translateX(0);
              }
            }

            @keyframes tShakeY {
              0% {
                transform: translateY(0);
              }
              20% {
                transform: translateY(-2px);
              }
              40% {
                transform: translateY(2px);
              }
              60% {
                transform: translateY(-1.2px);
              }
              80% {
                transform: translateY(1.2px);
              }
              100% {
                transform: translateY(0);
              }
            }

            @keyframes tWobble {
              0% {
                transform: translateX(0) rotate(0deg);
              }
              15% {
                transform: translateX(-3px) rotate(-0.35deg);
              }
              30% {
                transform: translateX(2.6px) rotate(0.35deg);
              }
              45% {
                transform: translateX(-2.2px) rotate(-0.25deg);
              }
              60% {
                transform: translateX(1.6px) rotate(0.25deg);
              }
              75% {
                transform: translateX(-1px) rotate(-0.15deg);
              }
              100% {
                transform: translateX(0) rotate(0deg);
              }
            }

            @keyframes tRubber {
              0% {
                transform: scale3d(1, 1, 1);
              }
              30% {
                transform: scale3d(1.02, 0.98, 1);
              }
              45% {
                transform: scale3d(0.99, 1.02, 1);
              }
              60% {
                transform: scale3d(1.015, 0.99, 1);
              }
              75% {
                transform: scale3d(1.005, 0.995, 1);
              }
              100% {
                transform: scale3d(1, 1, 1);
              }
            }

            @keyframes tPulse {
              0% {
                transform: scale(1);
              }
              50% {
                transform: scale(1.015);
              }
              100% {
                transform: scale(1);
              }
            }

            @keyframes tHeartbeat {
              0% {
                transform: scale(1);
              }
              12% {
                transform: scale(1.02);
              }
              24% {
                transform: scale(1);
              }
              36% {
                transform: scale(1.02);
              }
              60% {
                transform: scale(1);
              }
              100% {
                transform: scale(1);
              }
            }

            .t-anim-blink {
              animation: tBlink 1.8s ease-in-out infinite;
            }
            .t-anim-tada {
              animation: tTada 1.7s cubic-bezier(0.22, 1, 0.36, 1) infinite;
            }
            .t-anim-vibrate {
              animation: tVibrate 0.55s ease-in-out infinite;
            }
            .t-anim-shake-x {
              animation: tShakeX 0.85s ease-in-out infinite;
            }
            .t-anim-shake-y {
              animation: tShakeY 0.85s ease-in-out infinite;
            }
            .t-anim-wobble {
              animation: tWobble 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
            }
            .t-anim-rubber {
              animation: tRubber 1.45s cubic-bezier(0.22, 1, 0.36, 1) infinite;
            }
            .t-anim-pulse {
              animation: tPulse 1.6s ease-in-out infinite;
            }
            .t-anim-heartbeat {
              animation: tHeartbeat 1.65s ease-in-out infinite;
            }

            @media (prefers-reduced-motion: reduce) {
              [class*="t-anim-"] {
                animation: none !important;
              }
            }
          `}</style>
        </div>
      )}
    </>
  );
}

/* ---------------- Floating bar ---------------- */

function FloatingActionBar({
  busy,
  anchorRef,
  previewMode,
  onTogglePreview,
  onAdd,
  canAdd,
}: {
  busy: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  previewMode: boolean;
  onTogglePreview: () => void;
  onAdd: () => void;
  canAdd: boolean;
}) {
  const [pos, setPos] = useState<{ left: number; width: number }>({
    left: 0,
    width: 420,
  });

  useLayoutEffect(() => {
    let raf = 0;

    const compute = () => {
      const el = anchorRef.current;
      if (!el) return;

      const r = el.getBoundingClientRect();
      const centerX = r.left + r.width / 2;

      const maxW = Math.min(420, window.innerWidth - 24);
      const w = Math.max(280, Math.min(r.width, maxW));

      setPos({ left: Math.round(centerX), width: Math.round(w) });
    };

    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(compute);
    };

    schedule();

    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("scroll", schedule, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && anchorRef.current) {
      ro = new ResizeObserver(schedule);
      ro.observe(anchorRef.current);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      ro?.disconnect();
    };
  }, [anchorRef]);

  return (
    <div
      className="fixed z-[55] -translate-x-1/2"
      style={{
        left: pos.left,
        width: pos.width,
        bottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)",
      }}
    >
      <div className="rounded-2xl border border-black/10 bg-white/90 backdrop-blur px-3 py-3 shadow-[0_20px_70px_rgba(0,0,0,0.18)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePreview}
            className={cn(
              "h-11 w-11 rounded-xl border text-sm transition",
              "border-black/10 bg-black/[0.03] hover:bg-black/[0.06] text-black/70"
            )}
            title="Предпросмотр"
          >
            👁
          </button>

          <button
            type="button"
            disabled={busy || !canAdd}
            onClick={onAdd}
            className={cn(
              "flex-1 h-11 rounded-xl font-semibold transition",
              busy || !canAdd
                ? "bg-black/10 text-black/40 cursor-not-allowed"
                : "bg-[#2E9BFF] hover:brightness-110 text-white"
            )}
          >
            Добавить блок
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Media pick modal ---------------- */

function MediaPickModal({
  open,
  kind,
  busy,
  currentUrl,
  onClose,
  onPickFile,
  onPickLink,
}: {
  open: boolean;
  kind: MediaKind | null;
  busy: boolean;
  currentUrl: string;
  onClose: () => void;
  onPickFile: (file: File, kind: MediaKind) => void;
  onPickLink: (url: string, kind: MediaKind) => void;
}) {
  const [link, setLink] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setLink("");
  }, [open]);

  if (!open || !kind) return null;

  const title = kind === "avatar" ? "Аватар" : "Баннер";

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="p-5 space-y-4">
        <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-4">
          <div className="text-sm font-semibold mb-3">Текущее изображение</div>
          {currentUrl ? (
            <div
              className={cn(
                "overflow-hidden rounded-2xl border border-black/10 bg-black/[0.03]",
                kind === "avatar" ? "h-44" : "h-48"
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentUrl}
                alt={title}
                className={cn("h-full w-full", kind === "avatar" ? "object-contain" : "object-cover")}
              />
            </div>
          ) : (
            <div className="flex h-28 items-center justify-center rounded-2xl border border-black/10 bg-black/[0.03] text-sm text-black/50">
              Пока нет изображения
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className={cn(
                "rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]",
                busy && "opacity-50 cursor-not-allowed"
              )}
            >
              Загрузить файл
            </button>

            {currentUrl ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onPickLink("", kind)}
                className={cn(
                  "rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]",
                  busy && "opacity-50 cursor-not-allowed"
                )}
              >
                Удалить
              </button>
            ) : null}

            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                onPickFile(f, kind);
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-4">
          <div className="text-sm font-semibold mb-2">Или вставь ссылку</div>
          <div className="flex gap-2">
            <input
              className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/40"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://..."
            />
            <button
              type="button"
              disabled={busy || !link.trim()}
              className={cn(
                "rounded-xl bg-[#2E9BFF] px-4 text-sm font-semibold text-white hover:brightness-110",
                (busy || !link.trim()) && "opacity-60 cursor-not-allowed"
              )}
              onClick={() => {
                const u = link.trim();
                if (!u) return;
                onPickLink(u, kind);
              }}
            >
              Ок
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
          >
            Закрыть
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Taplink-like phone preview ---------------- */

function TaplinkPhonePreview({
  page,
  blocks,
  editable,
  onSelectBlock,
  onReorder,
  onEditPage,
  onEditAvatar,
  onEditBanner,
}: {
  page: Page | null;
  blocks: BlockRow[];
  editable: boolean;
  onSelectBlock: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onEditPage: () => void;
  onEditAvatar: () => void;
  onEditBanner: () => void;
}) {
  const p = ensurePageData(page);
  const titleStyle = p.data!.titleStyle!;
  const descStyle = p.data!.descriptionStyle!;

  return (
    <div className="min-h-[740px]">
      <div
        className={cn(
          "h-[170px] w-full overflow-hidden rounded-t-[34px] bg-[#EAF1FF]",
          editable && "cursor-pointer"
        )}
        onClick={() => editable && onEditBanner()}
      >
        {p.banner_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.banner_url} className="h-full w-full object-cover" alt="" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#94A3B8]">
            Баннер (нажми, чтобы загрузить)
          </div>
        )}
      </div>

      <div className="-mt-9 flex flex-col items-center px-6">
        <div
          className={cn(
            "h-[86px] w-[86px] overflow-hidden rounded-full border-4 border-[#F4F7FB] bg-white",
            editable && "cursor-pointer"
          )}
          onClick={() => editable && onEditAvatar()}
        >
          {p.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.avatar_url} className="h-full w-full object-cover" alt="" />
          ) : (
            <div className="flex h-full items-center justify-center text-[11px] text-[#94A3B8]">
              Аватар
            </div>
          )}
        </div>

        <div className="mt-3 text-center w-full">
          <div
            className={cn("font-semibold", editable && "cursor-pointer")}
            style={{
              fontFamily: titleStyle.fontFamily,
              fontSize: titleStyle.fontSize,
              color: titleStyle.color,
              textAlign: titleStyle.align,
            }}
            onClick={() => editable && onEditPage()}
          >
            {p.title ?? "tappo.moscow"}
          </div>

          {!!p.description && (
            <div
              className={cn("mt-1 leading-5", editable && "cursor-pointer")}
              style={{
                fontFamily: descStyle.fontFamily,
                fontSize: descStyle.fontSize,
                color: descStyle.color,
                textAlign: descStyle.align,
                whiteSpace: "pre-wrap",
              }}
              onClick={() => editable && onEditPage()}
            >
              {p.description}
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 px-6">
        <SortableBlocks
          blocks={blocks}
          editable={editable}
          onPick={(id) => editable && onSelectBlock(id)}
          onCommit={(ids) => onReorder(ids)}
        />
      </div>

      <div className="mt-8 pb-8 text-center text-xs text-[#9CA3AF]">
        Сделано на <span className="font-semibold">Tappo</span>
      </div>
    </div>
  );
}

/* ---------------- Sortable blocks ---------------- */
/* (ниже логика сортировки без изменений — только стили ручки оставляем светлыми, они и так норм) */

function SortableBlocks({
  blocks,
  editable,
  onPick,
  onCommit,
}: {
  blocks: BlockRow[];
  editable: boolean;
  onPick: (id: string) => void;
  onCommit: (ids: string[]) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [ids, setIds] = useState<string[]>(() => blocks.map((b) => b.id));
  const idsRef = useRef(ids);
  useEffect(() => {
    idsRef.current = ids;
  }, [ids]);

  const [draggingId, setDraggingId] = useState<string | null>(null);

  const [dragTop, setDragTop] = useState(0);
  const dragRafRef = useRef<number | null>(null);

  const dragMetaRef = useRef<{
    pointerId: number;
    offsetY: number;
    height: number;
    rootTop: number;
    rootHeight: number;
    moved: boolean;
    startIds: string[];
  } | null>(null);

  const suppressClickRef = useRef(false);

  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-row-id]"));
    const nextRects = new Map<string, DOMRect>();

    for (const el of els) {
      const id = el.dataset.rowId!;
      if (id === draggingId) continue;
      nextRects.set(id, el.getBoundingClientRect());
    }

    const prevRects = prevRectsRef.current;

    for (const el of els) {
      const id = el.dataset.rowId!;
      if (id === draggingId) continue;

      const prev = prevRects.get(id);
      const next = nextRects.get(id);
      if (!prev || !next) continue;

      const dy = prev.top - next.top;
      if (Math.abs(dy) < 0.5) continue;

      el.style.transform = `translateY(${dy}px)`;
      el.style.transition = "transform 0s";

      requestAnimationFrame(() => {
        el.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
        el.style.transform = "translateY(0)";
      });
    }

    prevRectsRef.current = nextRects;
  }, [ids, blocks, draggingId]);

  useEffect(() => {
    if (draggingId) return;
    setIds(blocks.map((b) => b.id));
  }, [blocks, draggingId]);

  const orderedBlocks = useMemo(() => {
    const map = new Map(blocks.map((b) => [b.id, b] as const));
    return ids.map((id) => map.get(id)).filter(Boolean) as BlockRow[];
  }, [blocks, ids]);

  function arrayEqual(a: string[], b: string[]) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function getRowEls() {
    const root = rootRef.current;
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLElement>("[data-row-id]"));
  }

  function offsetTopWithinRoot(el: HTMLElement, root: HTMLElement) {
    let top = 0;
    let cur: HTMLElement | null = el;
    while (cur && cur !== root) {
      top += cur.offsetTop;
      cur = cur.offsetParent as HTMLElement | null;
    }
    return top;
  }

  function measureRows() {
    const root = rootRef.current;
    if (!root) return null;

    const rootRect = root.getBoundingClientRect();
    const rows = getRowEls().map((el) => {
      const id = el.dataset.rowId!;
      const top = offsetTopWithinRoot(el, root);
      const height = el.offsetHeight;
      const mid = top + height / 2;
      return { id, top, height, mid };
    });

    return { rootRect, rows };
  }

  function indexFromClientY(clientY: number, ms: NonNullable<ReturnType<typeof measureRows>>) {
    const y = clientY - ms.rootRect.top;
    for (let i = 0; i < ms.rows.length; i++) {
      if (y < ms.rows[i].mid) return i;
    }
    return ms.rows.length;
  }

  function setDragTopRaf(nextTop: number) {
    if (dragRafRef.current) cancelAnimationFrame(dragRafRef.current);
    dragRafRef.current = requestAnimationFrame(() => setDragTop(nextTop));
  }

  function onHandlePointerDown(e: React.PointerEvent, id: string) {
    if (!editable) return;

    e.preventDefault();
    e.stopPropagation();

    const root = rootRef.current;
    if (!root) return;

    const rowEl = root.querySelector<HTMLElement>(`[data-row-id="${id}"]`);
    if (!rowEl) return;

    const rootRect = root.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();

    suppressClickRef.current = false;
    setDraggingId(id);

    const offsetY = e.clientY - rowRect.top;
    const clampedTop = Math.max(
      0,
      Math.min(rootRect.height - rowRect.height, rowRect.top - rootRect.top)
    );
    setDragTop(clampedTop);

    dragMetaRef.current = {
      pointerId: e.pointerId,
      offsetY,
      height: rowRect.height,
      rootTop: rootRect.top,
      rootHeight: rootRect.height,
      moved: false,
      startIds: idsRef.current.slice(),
    };

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      const meta = dragMetaRef.current;
      if (!meta || ev.pointerId !== meta.pointerId) return;

      ev.preventDefault();

      const dy = Math.abs(ev.clientY - (meta.rootTop + dragTop + meta.offsetY));
      if (dy > 2) {
        meta.moved = true;
        suppressClickRef.current = true;
      }

      const rawTop = ev.clientY - meta.rootTop - meta.offsetY;
      const nextTop = Math.max(0, Math.min(meta.rootHeight - meta.height, rawTop));
      setDragTopRaf(nextTop);

      const ms = measureRows();
      if (!ms) return;

      const current = idsRef.current;
      const without = current.filter((x) => x !== id);

      let insertPos = indexFromClientY(ev.clientY, ms);
      insertPos = Math.max(0, Math.min(without.length, insertPos));

      const next = [...without.slice(0, insertPos), id, ...without.slice(insertPos)];

      if (!arrayEqual(next, current)) {
        idsRef.current = next;
        setIds(next);
      }
    };

    const finish = (ev: PointerEvent) => {
      const meta = dragMetaRef.current;
      if (!meta || ev.pointerId !== meta.pointerId) return;

      dragMetaRef.current = null;

      const finalIds = idsRef.current.slice();
      setDraggingId(null);

      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);

      setTimeout(() => {
        suppressClickRef.current = false;
      }, 140);

      if (meta.moved && !arrayEqual(meta.startIds, finalIds)) onCommit(finalIds);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", finish, { passive: true });
    window.addEventListener("pointercancel", finish, { passive: true });
  }

  const draggingIndex = draggingId ? ids.indexOf(draggingId) : -1;
  const draggingBlock = draggingId ? orderedBlocks.find((b) => b.id === draggingId) ?? null : null;

  return (
    <div ref={rootRef} className="relative overflow-visible">
      <div className="space-y-3">
        {orderedBlocks.map((b) => {
          const isDragging = draggingId === b.id;

          if (isDragging && draggingBlock) {
            return (
              <div
                key={b.id}
                className="rounded-2xl border border-dashed border-[#2E9BFF]/25 bg-[#2E9BFF]/[0.04]"
                style={{ height: dragMetaRef.current?.height ?? 56 }}
              />
            );
          }

          return (
            <div
              key={b.id}
              data-row-id={b.id}
              className="relative"
              onClick={() => {
                if (suppressClickRef.current) return;
                onPick(b.id);
              }}
            >
              {editable && (
                <button
                  type="button"
                  aria-label="drag"
                  onPointerDown={(e) => onHandlePointerDown(e, b.id)}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  className={cn(
                    "absolute top-0 h-full w-[44px] rounded-xl",
                    "border border-black/10 bg-white/90",
                    "shadow-[0_10px_25px_rgba(0,0,0,0.12)]",
                    "flex items-center justify-center",
                    "cursor-grab active:cursor-grabbing",
                    "left-[-75px]"
                  )}
                  title="Перетащить"
                >
                  <span className="text-[#111827]/60 text-base leading-none">≡</span>
                </button>
              )}

              <PhoneBlock block={b} editable={editable} />
            </div>
          );
        })}
      </div>

      {editable && draggingId && draggingBlock && draggingIndex >= 0 && (
        <div className="absolute left-0 right-0 z-[30] pointer-events-none" style={{ top: dragTop }}>
          <div className="relative">
            <div
              className={cn(
                "absolute top-0 h-full w-[44px] rounded-xl",
                "border border-black/10 bg-white/90",
                "shadow-[0_10px_25px_rgba(0,0,0,0.12)]",
                "flex items-center justify-center",
                "left-[-75px]"
              )}
            >
              <span className="text-[#111827]/60 text-base leading-none">≡</span>
            </div>

            <div className="rounded-2xl ring-2 ring-[#2E9BFF]/25 shadow-[0_30px_80px_rgba(0,0,0,0.18)]">
              <PhoneBlock block={draggingBlock} editable={editable} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PhoneBlock({ block, editable }: { block: BlockRow; editable: boolean }) {
  const d = block.data ?? {};

  if (block.type === "text") {
    const td = ensureTextData(d);
    const s = td.style;
    const empty = !td.text || !td.text.trim();

    return (
      <div
        style={{
          color: empty ? "#94A3B8" : s.color,
          fontSize: s.fontSize,
          fontFamily: s.fontFamily,
          textAlign: s.align,
          whiteSpace: "pre-wrap",
        }}
        className={cn("px-1", "min-h-[18px]")}
      >
        {empty ? "Пустой текст" : td.text}
      </div>
    );
  }

  if (block.type === "button") {
    const bd = ensureButtonData(d);
    const s = bd.style;

    const shadowEnabled = s.shadow?.enabled;
    const shadowOpacity = clamp((s.shadow?.opacity ?? 52) / 100, 0, 1);

    const shadowCss = shadowEnabled
      ? `${s.shadow.x}px ${s.shadow.y}px ${s.shadow.blur}px ${s.shadow.spread}px ${hexToRgba(
          s.shadow.color,
          shadowOpacity
        )}`
      : "none";

    const opacity = clamp(1 - (s.opacity ?? 0) / 100, 0, 1);

    const inner = (
      <div
        style={{
          background: applyOpacityToColor(s.bgColor, opacity),
          borderRadius: s.radius,
          border: `${s.border.width}px solid ${s.border.color}`,
          boxShadow: shadowCss,
        }}
        className={cn("flex items-center gap-3 px-4 py-3", animClass(s.animation))}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white">
          {iconForButton(bd.icon)}
        </div>

        <div className="min-w-0">
          <div className="truncate text-[14px] font-semibold" style={{ color: s.titleColor }}>
            {bd.label ?? "Заголовок"}
          </div>
          <div className="truncate text-[12px]" style={{ color: s.subtitleColor }}>
            {bd.subtitle ?? "Подзаголовок"}
          </div>
        </div>
      </div>
    );

    if (!editable) {
      return (
        <a href={bd.url ?? "#"} target="_blank" rel="noreferrer" className="block">
          {inner}
        </a>
      );
    }

    return <div className="block">{inner}</div>;
  }

  if (block.type === "divider") {
    return <div className="h-px bg-[#D9E2F2]" />;
  }

  if (block.type === "image") {
    const im = ensureImageData(d);
    const aspect =
      im.w && im.h && im.w > 0 && im.h > 0 ? `${im.w} / ${im.h}` : undefined;

    return (
      <div
        className={cn("overflow-hidden rounded-2xl border border-[#D9E2F2] bg-white")}
        style={{
          width: "100%",
          aspectRatio: aspect,
        }}
      >
        {im.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={im.url} alt="image" className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full min-h-[120px] items-center justify-center text-[11px] text-[#94A3B8]">
            Нет изображения
          </div>
        )}
      </div>
    );
  }

  if (block.type === "map") {
    return <div className="h-24 rounded-2xl border border-[#D9E2F2] bg-white" />;
  }

  return null;
}

/* ---------------- Page edit ---------------- */

function PageEditTabs({
  page,
  onLocalChange,
  onPersist,
  onClose,
}: {
  page: Page;
  onLocalChange: (next: Page) => void;
  onPersist: (patch: Partial<Page>) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"content" | "design">("content");

  const titleStyle = page.data?.titleStyle!;
  const descStyle = page.data?.descriptionStyle!;

  return (
    <div>
      <div className="flex items-center gap-6 border-b border-black/10 px-5 pt-4">
        {[
          { key: "content", label: "КОНТЕНТ" },
          { key: "design", label: "ДИЗАЙН" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as any)}
            className={cn(
              "pb-3 text-xs font-semibold transition",
              tab === t.key
                ? "text-[#2E9BFF] border-b-2 border-[#2E9BFF]"
                : "text-black/50 hover:text-black"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-5 space-y-4">
        {tab === "content" ? (
          <>
            <Field label="Название">
              <input
                className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/40"
                value={page?.title ?? ""}
                onChange={(e) => onLocalChange({ ...page, title: e.target.value })}
                onBlur={(e) => onPersist({ title: e.target.value })}
                placeholder="Название страницы"
              />
            </Field>

            <Field label="Описание">
              <textarea
                className="min-h-[90px] w-full rounded-xl border border-black/10 bg-white p-3 text-sm outline-none placeholder:text-black/40"
                value={page?.description ?? ""}
                onChange={(e) => onLocalChange({ ...page, description: e.target.value })}
                onBlur={(e) => onPersist({ description: e.target.value })}
                placeholder="Описание под названием"
              />
            </Field>

            <div className="text-xs text-black/50">Сохраняется по потере фокуса (auto-save).</div>
          </>
        ) : (
          <>
            <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-4">
              <div className="text-sm font-semibold mb-3">Стиль названия</div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Размер">
                  <select
                    className="tappo-select h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
                    value={titleStyle.fontSize}
                    onChange={(e) => {
                      const next = ensurePageData({
                        ...page,
                        data: {
                          ...(page.data ?? {}),
                          titleStyle: { ...titleStyle, fontSize: e.target.value },
                        },
                      });
                      onLocalChange(next);
                      onPersist({ data: next.data });
                    }}
                  >
                    {FONT_SIZES_PAGE.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Цвет">
                  <ColorPicker
                    value={titleStyle.color ?? "#6B7280"}
                    onChange={(v) => {
                      const next = ensurePageData({
                        ...page,
                        data: {
                          ...(page.data ?? {}),
                          titleStyle: { ...titleStyle, color: v },
                        },
                      });
                      onLocalChange(next);
                      onPersist({ data: next.data });
                    }}
                  />
                </Field>
              </div>

              <Field label="Шрифт">
                <select
                  className="tappo-select h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
                  value={titleStyle.fontFamily}
                  onChange={(e) => {
                    const next = ensurePageData({
                      ...page,
                      data: {
                        ...(page.data ?? {}),
                        titleStyle: { ...titleStyle, fontFamily: e.target.value },
                      },
                    });
                    onLocalChange(next);
                    onPersist({ data: next.data });
                  }}
                >
                  {FONT_FAMILIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </Field>

              <Row
                label="Выравнивание"
                right={
                  <div className="flex gap-2">
                    <IconBtn
                      active={titleStyle.align === "left"}
                      onClick={() => {
                        const next = ensurePageData({
                          ...page,
                          data: {
                            ...(page.data ?? {}),
                            titleStyle: { ...titleStyle, align: "left" },
                          },
                        });
                        onLocalChange(next);
                        onPersist({ data: next.data });
                      }}
                      title="Слева"
                    >
                      ≡
                    </IconBtn>
                    <IconBtn
                      active={titleStyle.align === "center"}
                      onClick={() => {
                        const next = ensurePageData({
                          ...page,
                          data: {
                            ...(page.data ?? {}),
                            titleStyle: { ...titleStyle, align: "center" },
                          },
                        });
                        onLocalChange(next);
                        onPersist({ data: next.data });
                      }}
                      title="По центру"
                    >
                      ≣
                    </IconBtn>
                    <IconBtn
                      active={titleStyle.align === "right"}
                      onClick={() => {
                        const next = ensurePageData({
                          ...page,
                          data: {
                            ...(page.data ?? {}),
                            titleStyle: { ...titleStyle, align: "right" },
                          },
                        });
                        onLocalChange(next);
                        onPersist({ data: next.data });
                      }}
                      title="Справа"
                    >
                      ≡
                    </IconBtn>
                  </div>
                }
              />
            </div>

            <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-4">
              <div className="text-sm font-semibold mb-3">Стиль описания</div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Размер">
                  <select
                    className="tappo-select h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
                    value={descStyle.fontSize}
                    onChange={(e) => {
                      const next = ensurePageData({
                        ...page,
                        data: {
                          ...(page.data ?? {}),
                          descriptionStyle: { ...descStyle, fontSize: e.target.value },
                        },
                      });
                      onLocalChange(next);
                      onPersist({ data: next.data });
                    }}
                  >
                    {FONT_SIZES_PAGE_DESC.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Цвет">
                  <ColorPicker
                    value={descStyle.color ?? "#6B7280"}
                    onChange={(v) => {
                      const next = ensurePageData({
                        ...page,
                        data: {
                          ...(page.data ?? {}),
                          descriptionStyle: { ...descStyle, color: v },
                        },
                      });
                      onLocalChange(next);
                      onPersist({ data: next.data });
                    }}
                  />
                </Field>
              </div>

              <Field label="Шрифт">
                <select
                  className="tappo-select h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
                  value={descStyle.fontFamily}
                  onChange={(e) => {
                    const next = ensurePageData({
                      ...page,
                      data: {
                        ...(page.data ?? {}),
                        descriptionStyle: { ...descStyle, fontFamily: e.target.value },
                      },
                    });
                    onLocalChange(next);
                    onPersist({ data: next.data });
                  }}
                >
                  {FONT_FAMILIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </Field>

              <Row
                label="Выравнивание"
                right={
                  <div className="flex gap-2">
                    <IconBtn
                      active={descStyle.align === "left"}
                      onClick={() => {
                        const next = ensurePageData({
                          ...page,
                          data: {
                            ...(page.data ?? {}),
                            descriptionStyle: { ...descStyle, align: "left" },
                          },
                        });
                        onLocalChange(next);
                        onPersist({ data: next.data });
                      }}
                      title="Слева"
                    >
                      ≡
                    </IconBtn>
                    <IconBtn
                      active={descStyle.align === "center"}
                      onClick={() => {
                        const next = ensurePageData({
                          ...page,
                          data: {
                            ...(page.data ?? {}),
                            descriptionStyle: { ...descStyle, align: "center" },
                          },
                        });
                        onLocalChange(next);
                        onPersist({ data: next.data });
                      }}
                      title="По центру"
                    >
                      ≣
                    </IconBtn>
                    <IconBtn
                      active={descStyle.align === "right"}
                      onClick={() => {
                        const next = ensurePageData({
                          ...page,
                          data: {
                            ...(page.data ?? {}),
                            descriptionStyle: { ...descStyle, align: "right" },
                          },
                        });
                        onLocalChange(next);
                        onPersist({ data: next.data });
                      }}
                      title="Справа"
                    >
                      ≡
                    </IconBtn>
                  </div>
                }
              />
            </div>
          </>
        )}
      </div>

      <div className="flex items-center justify-end border-t border-black/10 px-5 py-4">
        <button
          type="button"
          className="rounded-xl bg-[#2E9BFF] px-4 py-2 text-sm font-semibold text-white hover:brightness-110"
          onClick={onClose}
        >
          Готово
        </button>
      </div>
    </div>
  );
}

/* ---------------- Edit modal content (tabs like Taplink) ---------------- */
/* логика та же, только светлые стили текста/бордеров */

function TaplinkEditModalContent({
  pageId,
  block,
  onChange,
  onReplaceBlockData,
}: {
  pageId: string;
  block: BlockRow;
  onChange: (patch: any) => void;
  onReplaceBlockData: (nextData: any) => void;
}) {
  const [tab, setTab] = useState<TabKey>("content");

  useEffect(() => {
    setTab("content");
  }, [block.id]);

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "content", label: "КОНТЕНТ" },
    { key: "design", label: "ДИЗАЙН" },
    { key: "settings", label: "НАСТРОЙКИ" },
    { key: "section", label: "СЕКЦИЯ" },
    { key: "modules", label: "МОДУЛИ" },
    { key: "stats", label: "СТАТИСТИКА" },
  ];

  return (
    <div>
      <div className="flex items-center gap-6 border-b border-black/10 px-5 pt-4">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "pb-3 text-xs font-semibold transition",
              tab === t.key
                ? "text-[#2E9BFF] border-b-2 border-[#2E9BFF]"
                : "text-black/50 hover:text-black"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-5">
        {block.type === "button" && (
          <ButtonEditTabs tab={tab} data={ensureButtonData(block.data)} onChange={onChange} />
        )}

        {block.type === "text" && (
          <TextEditTabs tab={tab} data={ensureTextData(block.data)} onChange={onChange} />
        )}

        {block.type === "image" && (
          <ImageEditTabs
            tab={tab}
            pageId={pageId}
            data={ensureImageData(block.data)}
            onReplace={(next) => onReplaceBlockData(next)}
          />
        )}

        {block.type !== "button" && block.type !== "text" && block.type !== "image" && (
          <div className="text-sm text-black/60">Для этого блока настройки добавим позже (MVP).</div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-black/10 px-5 py-4">
        <button
          type="button"
          className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
          onClick={() => {}}
        >
          Назад
        </button>
        <div className="text-xs text-black/50">Изменения сохраняются сразу</div>
      </div>
    </div>
  );
}

/* ---------------- Button tabs ---------------- */

function ButtonEditTabs({
  tab,
  data,
  onChange,
}: {
  tab: TabKey;
  data: ReturnType<typeof ensureButtonData>;
  onChange: (patch: any) => void;
}) {
  const s = data.style;

  if (tab === "content") {
    return (
      <div className="space-y-4">
        <PreviewMiniCard data={data} />

        <Field label="Заголовок">
          <input
            className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/40"
            value={data.label}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </Field>

        <Field label="Подзаголовок">
          <input
            className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/40"
            value={data.subtitle}
            onChange={(e) => onChange({ subtitle: e.target.value })}
          />
        </Field>

        <Field label="Ссылка">
          <input
            className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/40"
            value={data.url}
            onChange={(e) => onChange({ url: e.target.value })}
            placeholder="https://..."
          />
        </Field>

        <Field label="Иконка">
          <select
            className="tappo-select h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
            value={data.icon}
            onChange={(e) => onChange({ icon: e.target.value })}
          >
            <option value="none">Нет</option>
            <option value="telegram">Telegram</option>
            <option value="shield">Щит</option>
            <option value="user">Пользователь</option>
            <option value="globe">Глобус</option>
          </select>
        </Field>
      </div>
    );
  }

  if (tab === "design") {
    return (
      <div className="space-y-4">
        <PreviewMiniCard data={data} />

        <Row
          label="Анимация"
          right={
            <select
              className="tappo-select h-9 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
              value={s.animation}
              onChange={(e) => onChange({ style: { ...s, animation: e.target.value } })}
            >
              <option value="none">Нет</option>
              <option value="blink">Блик</option>
              <option value="ta_da">Та-да</option>
              <option value="vibrate">Вибрация</option>
              <option value="shake_x">Встряхивание X</option>
              <option value="shake_y">Встряхивание Y</option>
              <option value="wobble">Колебание</option>
              <option value="rubber">Резинка</option>
              <option value="pulse">Пульсирование</option>
              <option value="heartbeat">Сердцебиение</option>
            </select>
          }
        />

        <Row label="Цвет заголовка" right={<ColorPicker value={s.titleColor} onChange={(v) => onChange({ style: { ...s, titleColor: v } })} />} />
        <Row label="Цвет подзаголовка" right={<ColorPicker value={s.subtitleColor} onChange={(v) => onChange({ style: { ...s, subtitleColor: v } })} />} />
        <Row label="Цвет фона" right={<ColorPicker value={s.bgColor} onChange={(v) => onChange({ style: { ...s, bgColor: v } })} />} />

        <Row label="Прозрачность" right={<OpacitySlider value={s.opacity ?? 0} onChange={(v) => onChange({ style: { ...s, opacity: v } })} />} />

        <Row
          label="Обводка"
          right={
            <BorderControl
              width={s.border.width}
              color={s.border.color}
              onChange={(next) => onChange({ style: { ...s, border: next } })}
            />
          }
        />

        <Row
          label="Тень"
          right={<ShadowControl value={s.shadow} onChange={(next) => onChange({ style: { ...s, shadow: next } })} />}
        />
      </div>
    );
  }

  if (tab === "stats") {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-[#B45309]/30 bg-[#FFEDD5] p-3 text-sm text-[#9A3412]">
          Доступно на PRO тарифе{" "}
          <span className="float-right underline underline-offset-2 cursor-pointer">Подробнее</span>
        </div>

        <div className="text-xs text-black/60">
          Анализируйте поведение аудитории: клики и CTR каждой ссылки на странице.
        </div>

        <div className="flex items-center gap-2 text-sm text-black/60">
          <button className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-1.5">По дням</button>
          <button className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-1.5 opacity-60">По неделям</button>
          <button className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-1.5 opacity-60">По месяцам</button>
        </div>

        <div className="space-y-3 pt-2">
          <div>
            <div className="mb-2 text-sm font-semibold">Клики</div>
            <div className="flex h-40 items-center justify-center rounded-2xl bg-[#EAF1FF] text-sm text-black/60 border border-black/10">
              Недостаточно данных
            </div>
          </div>

          <div>
            <div className="mb-2 text-sm font-semibold">CTR</div>
            <div className="flex h-40 items-center justify-center rounded-2xl bg-[#EAF1FF] text-sm text-black/60 border border-black/10">
              Недостаточно данных
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <div className="text-sm text-black/60">Этот раздел добавим позже (MVP).</div>;
}

/* ---------------- Text tabs ---------------- */

const FONT_SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "28px", "32px"];
const FONT_SIZES_PAGE = ["12px", "14px", "16px", "18px", "20px"];
const FONT_SIZES_PAGE_DESC = ["12px", "13px", "14px", "15px", "16px"];

const FONT_FAMILIES = [
  "Inter",
  "Impact",
  "Days Sans Black",
  "Montserrat",
  "Roboto",
  "Open Sans",
  "Montserrat",
  "Poppins",
  "Nunito",
  "Rubik",
  "Raleway",
  "Ubuntu",
  "PT Sans",
  "PT Serif",
  "Playfair Display",
  "Merriweather",
  "Lora",
  "Oswald",
  "Manrope",
  "Jost",
  "Mulish",
  "Source Sans 3",
  "Work Sans",
  "Fira Sans",
  "Arial",
  "Georgia",
  "Times New Roman",
];

function TextEditTabs({
  tab,
  data,
  onChange,
}: {
  tab: TabKey;
  data: ReturnType<typeof ensureTextData>;
  onChange: (patch: any) => void;
}) {
  const style = data.style;
  if (tab !== "content" && tab !== "design") {
    return <div className="text-sm text-black/60">Для текста пока нужен только “Контент / Дизайн”.</div>;
  }

  return (
    <div className="space-y-4">
      <Field label="Текст">
        <textarea
          className="min-h-[120px] w-full rounded-xl border border-black/10 bg-white p-3 text-sm outline-none placeholder:text-black/40"
          value={data.text}
          onChange={(e) => onChange({ text: e.target.value })}
          placeholder="Введите текст..."
        />
      </Field>

      <Row
        label="Выравнивание"
        right={
          <div className="flex gap-2">
            <IconBtn active={style.align === "left"} onClick={() => onChange({ style: { ...style, align: "left" } })}>
              ≡
            </IconBtn>
            <IconBtn
              active={style.align === "center"}
              onClick={() => onChange({ style: { ...style, align: "center" } })}
            >
              ≣
            </IconBtn>
            <IconBtn
              active={style.align === "right"}
              onClick={() => onChange({ style: { ...style, align: "right" } })}
            >
              ≡
            </IconBtn>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <Field label="Размер">
          <select
            className="tappo-select h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
            value={style.fontSize}
            onChange={(e) => onChange({ style: { ...style, fontSize: e.target.value } })}
          >
            {FONT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Цвет">
          <ColorPicker value={style.color} onChange={(v) => onChange({ style: { ...style, color: v } })} />
        </Field>
      </div>

      <Field label="Шрифт">
        <select
          className="tappo-select h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none"
          value={style.fontFamily}
          onChange={(e) => onChange({ style: { ...style, fontFamily: e.target.value } })}
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

/* ---------------- Image tabs (upload + crop) ---------------- */

function CropPortalModal({
  open,
  title,
  onClose,
  onSave,
  saveDisabled,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSave: () => void;
  saveDisabled: boolean;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80]">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="absolute left-1/2 top-6 w-[min(980px,calc(100%-24px))] -translate-x-1/2 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_30px_120px_rgba(0,0,0,0.25)] max-h-[calc(100vh-48px)] flex flex-col">
        <div className="flex items-center justify-between border-b border-black/10 px-5 py-4 shrink-0">
          <div className="text-lg font-semibold">{title}</div>
          <button
            className="h-9 w-9 rounded-xl border border-black/10 bg-black/[0.03] hover:bg-black/[0.06]"
            onClick={onClose}
            aria-label="close"
            type="button"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        <div className="shrink-0 border-t border-black/10 bg-white px-5 py-4">
          <div className="flex items-center justify-end gap-2">
            <button
              className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
              onClick={onClose}
              type="button"
            >
              Отмена
            </button>
            <button
              className="rounded-xl bg-[#2E9BFF] px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
              type="button"
              disabled={saveDisabled}
              onClick={onSave}
            >
              Сохранить
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function ImageEditTabs({
  tab,
  pageId,
  data,
  onReplace,
}: {
  tab: TabKey;
  pageId: string;
  data: ReturnType<typeof ensureImageData>;
  onReplace: (nextData: any) => void;
}) {
  const [cropOpen, setCropOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>({
    unit: "%",
    x: 10,
    y: 10,
    width: 80,
    height: 80,
  });
  const [completed, setCompleted] = useState<PixelCrop | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    return () => {
      if (imgUrl) URL.revokeObjectURL(imgUrl);
    };
  }, [imgUrl]);

  if (tab !== "content" && tab !== "design") {
    return <div className="text-sm text-black/60">Для картинки пока нужен “Контент”.</div>;
  }

  async function uploadBlobToStorage(blob: Blob) {
    if (!pageId) throw new Error("Нет pageId");
    const path = `${pageId}/image-${Date.now()}.png`;
    const up = await supabase.storage.from("taplink-assets").upload(path, blob, {
      upsert: true,
      contentType: "image/png",
    });
    if (up.error) throw new Error(up.error.message);
    const pub = supabase.storage.from("taplink-assets").getPublicUrl(path);
    return pub.data.publicUrl;
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-4">
        <div className="text-sm font-semibold">Изображение</div>

        {data.url ? (
          <div className="mt-3">
            <div className="text-xs text-black/50 mb-2">Предпросмотр (как в блоке)</div>
            <div className="max-w-[360px]">
              <div
                className="overflow-hidden rounded-2xl border border-black/10 bg-white"
                style={{
                  width: "100%",
                  aspectRatio:
                    data.w && data.h && data.w > 0 && data.h > 0 ? `${data.w} / ${data.h}` : undefined,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={data.url} alt="img" className="h-full w-full object-contain" />
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex h-32 items-center justify-center rounded-2xl border border-black/10 bg-white text-sm text-black/50">
            Нет изображения
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <label className="cursor-pointer rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]">
            Загрузить
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;

                setCompleted(null);
                setCrop({ unit: "%", x: 10, y: 10, width: 80, height: 80 });

                const local = URL.createObjectURL(f);
                setImgUrl(local);
                setCropOpen(true);
              }}
            />
          </label>

          {data.url ? (
            <button
              className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
              onClick={() => onReplace({ ...data, url: "", w: null, h: null })}
              type="button"
            >
              Удалить
            </button>
          ) : null}
        </div>
      </div>

      <CropPortalModal
        open={cropOpen}
        title="Кадрирование"
        onClose={() => setCropOpen(false)}
        saveDisabled={!completed || !imgRef.current}
        onSave={async () => {
          if (!imgRef.current || !completed) return;

          const { blob, w, h } = await imageToCroppedBlobWithSize(
            imgRef.current,
            completed,
            "image/png"
          );

          const url = await uploadBlobToStorage(blob);
          onReplace({ ...data, url, w, h });
          setCropOpen(false);
        }}
      >
        {imgUrl ? (
          <div className="rounded-2xl border border-black/10 bg-black/[0.03] p-3">
            <ReactCrop crop={crop} onChange={(_, c) => setCrop(c)} onComplete={(c) => setCompleted(c)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgUrl}
                alt="crop"
                ref={(el) => {
                  imgRef.current = el;
                }}
                style={{
                  maxHeight: "70vh",
                  width: "100%",
                  objectFit: "contain",
                }}
              />
            </ReactCrop>
          </div>
        ) : (
          <div className="text-sm text-black/60">Нет изображения</div>
        )}
      </CropPortalModal>
    </div>
  );
}

/* ---------------- Modal + UI atoms ---------------- */

function Modal({
  open,
  onClose,
  title,
  rightSlot,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      <div
        className="absolute left-1/2 top-10 w-[min(980px,calc(100%-24px))] -translate-x-1/2
                   overflow-hidden rounded-2xl border border-black/10 bg-white
                   shadow-[0_30px_120px_rgba(0,0,0,0.25)]
                   max-h-[calc(100vh-80px)] flex flex-col"
      >
        <div className="flex items-center justify-between border-b border-black/10 px-5 py-4 shrink-0">
          <div className="text-lg font-semibold">{title}</div>
          <div className="flex items-center gap-2">
            {rightSlot}
            <button
              className="h-9 w-9 rounded-xl border border-black/10 bg-black/[0.03] hover:bg-black/[0.06]"
              onClick={onClose}
              aria-label="close"
              type="button"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-xs text-black/60">{label}</div>
      {children}
    </div>
  );
}

function Row({ label, right }: { label: string; right: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="text-sm text-black/80">{label}</div>
      <div className="shrink-0">{right}</div>
    </div>
  );
}

function IconBtn({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(
        "h-9 w-11 rounded-xl border flex items-center justify-center transition font-semibold",
        active
          ? "border-[#2E9BFF]/40 bg-[#2E9BFF]/15 text-[#0B4E8A]"
          : "border-black/10 bg-black/[0.03] text-black/70 hover:bg-black/[0.06]"
      )}
    >
      {children}
    </button>
  );
}

/* ---------------- Link share modal ---------------- */

function LinkShareModal({
  open,
  onClose,
  slug,
  pageId,
}: {
  open: boolean;
  onClose: () => void;
  slug: string | null;
  pageId: string;
}) {
  const [tab, setTab] = useState<"qr" | "link" | "widget">("qr");
  const [copied, setCopied] = useState<string | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const publicUrl = slug ? `${origin}/p/${slug}` : "";

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(null);
    setTab("qr");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!publicUrl) return;
    if (!canvasRef.current) return;

    let alive = true;

    (async () => {
      try {
        const mod: any = await import("qrcode");
        const QRCode: any = mod?.default ?? mod;
        if (!alive) return;

        await QRCode.toCanvas(canvasRef.current!, publicUrl, {
          margin: 2,
          width: 240,
          errorCorrectionLevel: "M",
        });
      } catch {
        // noop
      }
    })();

    return () => {
      alive = false;
    };
  }, [open, publicUrl]);

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1200);
    } catch {
      setCopied(null);
    }
  }

  function downloadQrPng() {
    const c = canvasRef.current;
    if (!c) return;

    const a = document.createElement("a");
    a.download = `tappo-qr-${slug ?? "page"}.png`;
    a.href = c.toDataURL("image/png");
    a.click();
  }

  const widgetCode = publicUrl
    ? `<a href="${publicUrl}" target="_blank" rel="noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:10px 14px;border-radius:12px;background:#111827;color:#fff;text-decoration:none;font-family:Inter,Arial;font-size:14px;">Открыть страницу</a>`
    : "";

  return (
    <Modal open={open} onClose={onClose} title="Получение ссылки">
      <div className="p-5">
        {!slug ? (
          <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-4 text-sm text-black/70">
            У страницы пока нет slug. Задай slug в настройках страницы — и ссылка появится.
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 rounded-2xl border border-black/10 bg-black/[0.02] p-2">
              <button
                type="button"
                onClick={() => setTab("qr")}
                className={cn(
                  "h-9 flex-1 rounded-xl text-sm font-semibold transition",
                  tab === "qr" ? "bg-white border border-black/10" : "bg-transparent text-black/70 hover:bg-black/[0.04]"
                )}
              >
                QR-код
              </button>
              <button
                type="button"
                onClick={() => setTab("link")}
                className={cn(
                  "h-9 flex-1 rounded-xl text-sm font-semibold transition",
                  tab === "link" ? "bg-white border border-black/10" : "bg-transparent text-black/70 hover:bg-black/[0.04]"
                )}
              >
                Ссылка
              </button>
              <button
                type="button"
                onClick={() => setTab("widget")}
                className={cn(
                  "h-9 flex-1 rounded-xl text-sm font-semibold transition",
                  tab === "widget" ? "bg-white border border-black/10" : "bg-transparent text-black/70 hover:bg-black/[0.04]"
                )}
              >
                Виджет на сайт
              </button>
            </div>

            {tab === "qr" && (
              <div className="mt-4 rounded-2xl border border-black/10 bg-black/[0.02] p-4">
                <div className="text-sm font-semibold text-black/90">QR-код</div>

                <div className="mt-3 flex flex-col items-center gap-3">
                  <div className="rounded-2xl border border-black/10 bg-white p-4">
                    <canvas ref={canvasRef} />
                  </div>

                  <button
                    type="button"
                    onClick={downloadQrPng}
                    className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
                  >
                    Скачать файл
                  </button>

                  <div className="text-xs text-black/50">
                    Ссылка внутри QR: <span className="text-black/80">{publicUrl}</span>
                  </div>
                </div>
              </div>
            )}

            {tab === "link" && (
              <div className="mt-4 rounded-2xl border border-black/10 bg-black/[0.02] p-4">
                <div className="text-sm font-semibold text-black/90">Адрес вашей страницы</div>

                <div className="mt-3 flex gap-2">
                  <input
                    readOnly
                    value={publicUrl}
                    className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none text-black/80"
                  />
                  <button
                    type="button"
                    onClick={() => copy(publicUrl, "link")}
                    className="h-10 rounded-xl bg-[#2E9BFF] px-4 text-sm font-semibold text-white hover:brightness-110"
                  >
                    {copied === "link" ? "Скопировано" : "Копировать"}
                  </button>
                </div>

                <div className="mt-3 text-xs text-black/50">
                  Публичная версия открывается через <b>/p/slug</b>.
                </div>
              </div>
            )}

            {tab === "widget" && (
              <div className="mt-4 rounded-2xl border border-black/10 bg-black/[0.02] p-4">
                <div className="text-sm font-semibold text-black/90">Виджет на сайт</div>

                <div className="mt-2 text-xs text-black/50">Скопируй код и вставь в HTML-разметку сайта.</div>

                <div className="mt-3 flex gap-2">
                  <textarea
                    readOnly
                    value={widgetCode}
                    className="min-h-[110px] w-full rounded-xl border border-black/10 bg-white p-3 text-xs outline-none text-black/80"
                  />
                  <button
                    type="button"
                    onClick={() => copy(widgetCode, "widget")}
                    className="h-10 shrink-0 rounded-xl bg-[#2E9BFF] px-4 text-sm font-semibold text-white hover:brightness-110"
                  >
                    {copied === "widget" ? "Скопировано" : "Копировать"}
                  </button>
                </div>

                <div className="mt-3 text-xs text-black/50">
                  (MVP) Сейчас это простая кнопка-ссылка. Позже заменим на реальный скрипт-виджет.
                  <span className="block text-black/40">pageId: {pageId}</span>
                </div>
              </div>
            )}
          </>
        )}

        <div className="mt-5 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-2 text-sm hover:bg-black/[0.06]"
          >
            Закрыть
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Color picker ---------------- */

const PALETTE = [
  "#FFFFFF",
  "#111827",
  "#1F2937",
  "#6B7280",
  "#DC2626",
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#10B981",
  "#22C55E",
  "#06B6D4",
  "#3B82F6",
  "#6366F1",
  "#8B5CF6",
  "#EC4899",
  "#F43F5E",
];

function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const { openId, setOpenId } = usePickerController();
  const open = openId === id;

  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const btn = btnRef.current;
    if (!btn) return;

    const r = btn.getBoundingClientRect();
    const panelW = 320;
    const panelH = 260;
    const pad = 10;

    let left = r.right - panelW;
    let top = r.bottom + 8;

    left = clamp(left, pad, window.innerWidth - panelW - pad);

    if (top + panelH > window.innerHeight - pad) {
      top = r.top - panelH - 8;
    }
    top = clamp(top, pad, window.innerHeight - panelH - pad);

    setPos({ top, left });
  }, [open]);

  return (
    <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpenId(open ? null : id)}
        className="flex h-10 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-sm hover:bg-black/[0.03]"
      >
        <span className="inline-block h-5 w-8 rounded-md border border-black/10" style={{ background: value }} />
        <span className="text-black/80">{value}</span>
        <span className="ml-2 text-black/40">▾</span>
      </button>

      {open &&
        createPortal(
          <div
            className="z-[9999] w-[320px] rounded-2xl border border-black/10 bg-white p-3 shadow-[0_20px_60px_rgba(0,0,0,0.18)]"
            style={{ position: "fixed", top: pos.top, left: pos.left }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="text-xs text-black/60 mb-2">Палитра</div>
            <div className="grid grid-cols-8 gap-2">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  className="h-7 w-7 rounded-md border border-black/10"
                  style={{ background: c }}
                  onClick={() => {
                    onChange(c);
                    setOpenId(null);
                  }}
                  type="button"
                  title={c}
                />
              ))}
            </div>

            <div className="mt-3 text-xs text-black/60">Свой цвет</div>
            <div className="mt-2 flex gap-2">
              <input
                className="h-10 flex-1 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/40"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="#RRGGBB / rgba()"
              />
              <button
                className="h-10 rounded-xl border border-black/10 bg-black/[0.03] px-3 hover:bg-black/[0.06]"
                onClick={() => setOpenId(null)}
                type="button"
              >
                OK
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

function OpacitySlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <input type="range" min={0} max={100} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <div className="w-10 text-right text-xs text-black/60">{value}%</div>
    </div>
  );
}

function BorderControl({
  width,
  color,
  onChange,
}: {
  width: number;
  color: string;
  onChange: (next: { width: number; color: string }) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center overflow-hidden rounded-xl border border-black/10 bg-white">
        <button
          className="h-9 w-9 hover:bg-black/[0.03]"
          onClick={() => onChange({ width: Math.max(0, (width ?? 0) - 1), color })}
          type="button"
        >
          −
        </button>
        <div className="px-3 text-sm text-black/80">{width}px</div>
        <button
          className="h-9 w-9 hover:bg-black/[0.03]"
          onClick={() => onChange({ width: (width ?? 0) + 1, color })}
          type="button"
        >
          +
        </button>
      </div>

      <ColorPicker value={color} onChange={(v) => onChange({ width, color: v })} />
    </div>
  );
}

function ShadowControl({ value, onChange }: { value: any; onChange: (next: any) => void }) {
  const v = value ?? {};
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={cn(
          "h-9 rounded-xl border px-3 text-sm",
          v.enabled ? "border-[#2E9BFF]/40 bg-[#2E9BFF]/15 text-[#0B4E8A]" : "border-black/10 bg-black/[0.03] hover:bg-black/[0.06]"
        )}
        onClick={() => onChange({ ...v, enabled: !v.enabled })}
      >
        {v.enabled ? "Вкл" : "Нет"}
      </button>

      <div className="rounded-xl border border-black/10 bg-white px-3 py-2 text-xs text-black/70">
        <div className="flex gap-3">
          <label className="flex items-center gap-1">
            X{" "}
            <input
              className="w-14 rounded-md border border-black/10 bg-white px-2 py-1"
              value={v.x ?? 5}
              onChange={(e) => onChange({ ...v, x: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="flex items-center gap-1">
            Y{" "}
            <input
              className="w-14 rounded-md border border-black/10 bg-white px-2 py-1"
              value={v.y ?? 5}
              onChange={(e) => onChange({ ...v, y: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="flex items-center gap-1">
            Blur{" "}
            <input
              className="w-14 rounded-md border border-black/10 bg-white px-2 py-1"
              value={v.blur ?? 17}
              onChange={(e) => onChange({ ...v, blur: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="flex items-center gap-1">
            Spread{" "}
            <input
              className="w-14 rounded-md border border-black/10 bg-white px-2 py-1"
              value={v.spread ?? 0}
              onChange={(e) => onChange({ ...v, spread: Number(e.target.value) || 0 })}
            />
          </label>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className="text-xs text-black/60">Цвет</div>
          <ColorPicker value={v.color ?? "#000000"} onChange={(c) => onChange({ ...v, color: c })} />
          <div className="text-xs text-black/60">Прозрачность</div>
          <input
            className="w-16 rounded-md border border-black/10 bg-white px-2 py-1"
            value={v.opacity ?? 52}
            onChange={(e) => onChange({ ...v, opacity: Number(e.target.value) || 0 })}
          />
          <span className="text-xs text-black/50">%</span>
        </div>
      </div>
    </div>
  );
}

function PreviewMiniCard({ data }: { data: ReturnType<typeof ensureButtonData> }) {
  const s = data.style;
  const shadowEnabled = s.shadow.enabled;
  const shadowOpacity = clamp((s.shadow.opacity ?? 52) / 100, 0, 1);

  const shadowCss = shadowEnabled
    ? `${s.shadow.x}px ${s.shadow.y}px ${s.shadow.blur}px ${s.shadow.spread}px ${hexToRgba(
        s.shadow.color,
        shadowOpacity
      )}`
    : "none";

  const opacity = clamp(1 - (s.opacity ?? 0) / 100, 0, 1);

  return (
    <div className="rounded-2xl bg-[#F4F7FB] border border-black/10 p-4">
      <div
        className={cn("rounded-xl px-4 py-3 flex items-center gap-3", animClass(s.animation))}
        style={{
          background: applyOpacityToColor(s.bgColor, opacity),
          borderRadius: s.radius,
          border: `${s.border.width}px solid ${s.border.color}`,
          boxShadow: shadowCss,
        }}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white">
          {iconForButton(data.icon)}
        </div>
        <div className="min-w-0">
          <div className="truncate text-[14px] font-semibold" style={{ color: s.titleColor }}>
            {data.label}
          </div>
          <div className="truncate text-[12px]" style={{ color: s.subtitleColor }}>
            {data.subtitle}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Add tiles ---------------- */

function AddTile({
  title,
  icon,
  badge,
  disabled,
  onClick,
}: {
  title: string;
  icon: string;
  badge?: "pro" | "biz";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative rounded-2xl border border-black/10 bg-white p-4 text-left hover:bg-black/[0.03] transition",
        disabled && "opacity-50 cursor-not-allowed"
      )}
    >
      {badge && (
        <div
          className={cn(
            "absolute right-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
            badge === "pro" ? "bg-[#A78BFA] text-white" : "bg-[#F97316] text-white"
          )}
        >
          {badge}
        </div>
      )}
      <div className="text-3xl text-black/60">{icon}</div>
      <div className="mt-3 text-sm font-semibold">{title}</div>
    </button>
  );
}

/* ---------------- Helpers ---------------- */

function iconForButton(icon: string) {
  if (icon === "telegram") return "✈";
  if (icon === "shield") return "🛡";
  if (icon === "user") return "👤";
  if (icon === "globe") return "🌐";
  return "◯";
}

function animClass(a: ButtonAnim) {
  if (a === "blink") return "t-anim-blink";
  if (a === "ta_da") return "t-anim-tada";
  if (a === "vibrate") return "t-anim-vibrate";
  if (a === "shake_x") return "t-anim-shake-x";
  if (a === "shake_y") return "t-anim-shake-y";
  if (a === "wobble") return "t-anim-wobble";
  if (a === "rubber") return "t-anim-rubber";
  if (a === "pulse") return "t-anim-pulse";
  if (a === "heartbeat") return "t-anim-heartbeat";
  return "";
}
