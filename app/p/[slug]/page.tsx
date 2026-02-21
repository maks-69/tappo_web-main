import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";

type Align = "left" | "center" | "right";
type BlockType = "button" | "text" | "image" | "divider" | "map";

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

type PageRow = {
  id: string;
  title: string | null;
  description: string | null;
  slug: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  data: PageStyle | null;
};

type BlockRow = {
  id: string;
  type: BlockType;
  position: number;
  data: any;
};

function getSupabaseKeys() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISH_KEY ||
    "";
  return { url, key };
}

function ensurePageData(p: PageRow | null): PageRow {
  const page = (p ?? ({} as any)) as PageRow;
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
    text: typeof d.text === "string" ? d.text : d.value ?? "",
    style: {
      fontFamily: style.fontFamily ?? "Inter",
      fontSize: style.fontSize ?? "16px",
      color: style.color ?? "#111827",
      align: (style.align ?? "center") as Align,
    },
  };
}

function ensureButtonData(data: any) {
  const d = data ?? {};
  const style = d.style ?? {};
  const border = style.border ?? {};
  const shadow = style.shadow ?? {};

  return {
    label: d.label ?? "Заголовок",
    subtitle: d.subtitle ?? "Подзаголовок",
    url: d.url ?? "#",
    icon: d.icon ?? "globe",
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
        // ✅ robust enabled (true / "true" / 1)
        enabled: shadow.enabled === true || shadow.enabled === "true" || shadow.enabled === 1,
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

function ensureImageData(data: any) {
  const d = data ?? {};
  return {
    url: d.url ?? "",
    w: typeof d.w === "number" ? d.w : null,
    h: typeof d.h === "number" ? d.h : null,
  };
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

/** ✅ always respects alpha, even if input is rgb/rgba */
function colorToRgbaWithAlpha(input: string, alpha01: number) {
  const a = clamp(alpha01, 0, 1);
  const s = (input ?? "").trim();

  const rgba = s.match(
    /^rgba\s*\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)\s*$/i
  );
  if (rgba) {
    const r = Number(rgba[1]);
    const g = Number(rgba[2]);
    const b = Number(rgba[3]);
    return `rgba(${r},${g},${b},${a})`;
  }

  const rgb = s.match(
    /^rgb\s*\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)\s*$/i
  );
  if (rgb) {
    const r = Number(rgb[1]);
    const g = Number(rgb[2]);
    const b = Number(rgb[3]);
    return `rgba(${r},${g},${b},${a})`;
  }

  const clean = s.replace("#", "");
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  return `rgba(0,0,0,${a})`;
}

/** ✅ apply opacity only to the background color */
function applyOpacityToColor(color: string, alpha01: number) {
  // for background we want alpha applied; reuse same helper
  return colorToRgbaWithAlpha(color, alpha01);
}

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

export default async function PublicTaplinkByPSlug(props: {
  params: Promise<{ slug: string }>;
}) {
  const { params } = props;
  const { slug } = await params;

  const { url, key } = getSupabaseKeys();
  if (!url || !key) return notFound();

  const supabase = createClient(url, key);

  const { data: page, error: pageErr } = await supabase
    .from("pages1")
    .select("id,title,description,slug,avatar_url,banner_url,data")
    .eq("slug", slug)
    .single();

  if (pageErr || !page) return notFound();

  const { data: blocksData } = await supabase
    .from("taplink_blocks")
    .select("id,type,position,data")
    .eq("page_id", (page as any).id)
    .order("position", { ascending: true });

  const blocks = ((blocksData || []) as any[]).map((b) => ({
    ...b,
    type: b.type as BlockType,
    data:
      b.type === "text"
        ? ensureTextData(b.data)
        : b.type === "button"
        ? ensureButtonData(b.data)
        : b.type === "image"
        ? ensureImageData(b.data)
        : b.data,
  })) as BlockRow[];

  const p = ensurePageData(page as PageRow);
  const titleStyle = p.data!.titleStyle!;
  const descStyle = p.data!.descriptionStyle!;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0E1014",
        display: "flex",
        justifyContent: "center",
        padding: "24px 12px",
      }}
    >
      {/* ✅ CSS без styled-jsx (работает в Server Component) */}
      <style>{`
        [class*="t-anim-"] {
          will-change: transform, filter;
          transform-origin: center;
          backface-visibility: hidden;
          transform: translateZ(0);
        }

        @keyframes tBlink {
          0% { filter: brightness(1); }
          50% { filter: brightness(1.08); }
          100% { filter: brightness(1); }
        }

        @keyframes tTada {
          0% { transform: scale(1) rotate(0deg); }
          12% { transform: scale(0.99) rotate(-0.4deg); }
          24% { transform: scale(1.01) rotate(0.4deg); }
          36% { transform: scale(1.015) rotate(-0.35deg); }
          48% { transform: scale(1.01) rotate(0.35deg); }
          60% { transform: scale(1.012) rotate(-0.25deg); }
          72% { transform: scale(1.008) rotate(0.25deg); }
          100% { transform: scale(1) rotate(0deg); }
        }

        @keyframes tVibrate {
          0% { transform: translate(0,0); }
          20% { transform: translate(-0.6px,0.6px); }
          40% { transform: translate(-0.6px,-0.6px); }
          60% { transform: translate(0.6px,0.6px); }
          80% { transform: translate(0.6px,-0.6px); }
          100% { transform: translate(0,0); }
        }

        @keyframes tShakeX {
          0% { transform: translateX(0); }
          20% { transform: translateX(-2px); }
          40% { transform: translateX(2px); }
          60% { transform: translateX(-1.2px); }
          80% { transform: translateX(1.2px); }
          100% { transform: translateX(0); }
        }

        @keyframes tShakeY {
          0% { transform: translateY(0); }
          20% { transform: translateY(-2px); }
          40% { transform: translateY(2px); }
          60% { transform: translateY(-1.2px); }
          80% { transform: translateY(1.2px); }
          100% { transform: translateY(0); }
        }

        @keyframes tWobble {
          0% { transform: translateX(0) rotate(0deg); }
          15% { transform: translateX(-3px) rotate(-0.35deg); }
          30% { transform: translateX(2.6px) rotate(0.35deg); }
          45% { transform: translateX(-2.2px) rotate(-0.25deg); }
          60% { transform: translateX(1.6px) rotate(0.25deg); }
          75% { transform: translateX(-1px) rotate(-0.15deg); }
          100% { transform: translateX(0) rotate(0deg); }
        }

        @keyframes tRubber {
          0% { transform: scale3d(1,1,1); }
          30% { transform: scale3d(1.02,0.98,1); }
          45% { transform: scale3d(0.99,1.02,1); }
          60% { transform: scale3d(1.015,0.99,1); }
          75% { transform: scale3d(1.005,0.995,1); }
          100% { transform: scale3d(1,1,1); }
        }

        @keyframes tPulse {
          0% { transform: scale(1); }
          50% { transform: scale(1.015); }
          100% { transform: scale(1); }
        }

        @keyframes tHeartbeat {
          0% { transform: scale(1); }
          12% { transform: scale(1.02); }
          24% { transform: scale(1); }
          36% { transform: scale(1.02); }
          60% { transform: scale(1); }
          100% { transform: scale(1); }
        }

        .t-anim-blink { animation: tBlink 1.8s ease-in-out infinite; }
        .t-anim-tada { animation: tTada 1.7s cubic-bezier(0.22,0.61,0.36,1) infinite; }
        .t-anim-vibrate { animation: tVibrate 0.55s ease-in-out infinite; }
        .t-anim-shake-x { animation: tShakeX 0.85s ease-in-out infinite; }
        .t-anim-shake-y { animation: tShakeY 0.85s ease-in-out infinite; }
        .t-anim-wobble { animation: tWobble 1.6s cubic-bezier(0.22,0.61,0.36,1) infinite; }
        .t-anim-rubber { animation: tRubber 1.45s cubic-bezier(0.22,0.61,0.36,1) infinite; }
        .t-anim-pulse { animation: tPulse 1.6s ease-in-out infinite; }
        .t-anim-heartbeat { animation: tHeartbeat 1.65s ease-in-out infinite; }

        @media (prefers-reduced-motion: reduce) {
          [class*="t-anim-"] { animation: none !important; }
        }
      `}</style>

      <div style={{ width: 390, maxWidth: "100%" }}>
        <div
          style={{
            borderRadius: 34,
            overflow: "hidden",
            background: "#F4F7FB",
            boxShadow: "0 20px 80px rgba(0,0,0,0.55)",
          }}
        >
          {/* banner */}
          <div style={{ height: 170, background: "#EAF1FF", overflow: "hidden" }}>
            {p.banner_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.banner_url}
                alt="banner"
                style={{ height: "100%", width: "100%", objectFit: "cover" }}
              />
            ) : (
              <div
                style={{
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  color: "#94A3B8",
                }}
              >
                Баннер
              </div>
            )}
          </div>

          {/* avatar + title */}
          <div
            style={{
              marginTop: -36,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              padding: "0 24px",
            }}
          >
            <div
              style={{
                width: 86,
                height: 86,
                borderRadius: 9999,
                overflow: "hidden",
                background: "#fff",
                border: "4px solid #F4F7FB",
                boxShadow: "0 2px 10px rgba(0,0,0,0.10)",
              }}
            >
              {p.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.avatar_url}
                  alt="avatar"
                  style={{ height: "100%", width: "100%", objectFit: "cover" }}
                />
              ) : (
                <div
                  style={{
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    color: "#94A3B8",
                  }}
                >
                  Аватар
                </div>
              )}
            </div>

            <div style={{ marginTop: 12, width: "100%" }}>
              <div
                style={{
                  fontFamily: titleStyle.fontFamily,
                  fontSize: titleStyle.fontSize,
                  color: titleStyle.color,
                  textAlign: titleStyle.align,
                  fontWeight: 600,
                }}
              >
                {p.title || "tappo.moscow"}
              </div>

              {!!p.description && (
                <div
                  style={{
                    marginTop: 6,
                    whiteSpace: "pre-wrap",
                    fontFamily: descStyle.fontFamily,
                    fontSize: descStyle.fontSize,
                    color: descStyle.color,
                    textAlign: descStyle.align,
                    lineHeight: "20px",
                  }}
                >
                  {p.description}
                </div>
              )}
            </div>
          </div>

          {/* blocks */}
          <div style={{ padding: "24px 24px 10px" }}>
            <div style={{ display: "grid", gap: 12 }}>
              {blocks.map((b) => {
                if (b.type === "text") {
                  const td = ensureTextData(b.data);
                  const s = td.style;
                  const empty = !td.text || !td.text.trim();

                  return (
                    <div
                      key={b.id}
                      style={{
                        whiteSpace: "pre-wrap",
                        fontFamily: s.fontFamily,
                        fontSize: s.fontSize,
                        color: empty ? "#94A3B8" : s.color,
                        textAlign: s.align,
                        minHeight: 18,
                      }}
                    >
                      {empty ? "Пустой текст" : td.text}
                    </div>
                  );
                }

                if (b.type === "divider") {
                  return <div key={b.id} style={{ height: 1, background: "#D9E2F2" }} />;
                }

                if (b.type === "image") {
                  const im = ensureImageData(b.data);
                  const aspect =
                    im.w && im.h && im.w > 0 && im.h > 0 ? `${im.w} / ${im.h}` : undefined;

                  return (
                    <div
                      key={b.id}
                      style={{
                        width: "100%",
                        aspectRatio: aspect,
                        borderRadius: 16,
                        overflow: "hidden",
                        border: "1px solid #D9E2F2",
                        background: "#fff",
                        minHeight: aspect ? undefined : 120,
                      }}
                    >
                      {im.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={im.url}
                          alt="image"
                          style={{ height: "100%", width: "100%", objectFit: "contain" }}
                        />
                      ) : (
                        <div
                          style={{
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 11,
                            color: "#94A3B8",
                          }}
                        >
                          Нет изображения
                        </div>
                      )}
                    </div>
                  );
                }

                if (b.type === "map") {
                  return (
                    <div
                      key={b.id}
                      style={{
                        height: 96,
                        borderRadius: 16,
                        border: "1px solid #D9E2F2",
                        background: "#fff",
                      }}
                    />
                  );
                }

                // button
                const bd = ensureButtonData(b.data);
                const s = bd.style;

                // ✅ background opacity only (DO NOT set opacity on the whole card)
                const bgOpacity01 = clamp(1 - (s.opacity ?? 0) / 100, 0, 1);

                const shadowEnabled = !!s.shadow?.enabled;
                const shadowOpacity01 = clamp((s.shadow?.opacity ?? 52) / 100, 0, 1);

                // ✅ correct order: x y blur spread color
                const shadowCss = shadowEnabled
                  ? `${s.shadow.x}px ${s.shadow.y}px ${s.shadow.blur}px ${s.shadow.spread}px ${colorToRgbaWithAlpha(
                      s.shadow.color,
                      shadowOpacity01
                    )}`
                  : "none";

                return (
                  <a
                    key={b.id}
                    href={bd.url || "#"}
                    target="_blank"
                    rel="noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    <div
                      className={animClass(s.animation)}
                      style={{
                        background: applyOpacityToColor(s.bgColor, bgOpacity01),
                        borderRadius: s.radius,
                        border: `${s.border.width}px solid ${s.border.color}`,
                        boxShadow: shadowCss,
                        padding: "12px 16px",
                        display: "flex",
                        gap: 12,
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 12,
                          background: "rgba(255,255,255,0.20)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#fff",
                          fontSize: 18,
                        }}
                      >
                        {iconForButton(bd.icon)}
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: s.titleColor,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {bd.label}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: s.subtitleColor,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {bd.subtitle}
                        </div>
                      </div>
                    </div>
                  </a>
                );
              })}
            </div>

            <div
              style={{
                paddingTop: 18,
                textAlign: "center",
                fontSize: 12,
                color: "rgba(107,114,128,0.8)",
              }}
            >
              Сделано на <span style={{ fontWeight: 700 }}>Tappo</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
