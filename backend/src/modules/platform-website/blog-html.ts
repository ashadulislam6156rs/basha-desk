import sanitizeHtml from "sanitize-html";

const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/i];
const ALIGN = [/^(left|center|right|justify)$/];

/**
 * ব্লগের HTML পাবলিক পেজে সরাসরি বসে, তাই লেখার সময় (এবং পড়ার সময়ও) allowlist দিয়ে ছেঁকে নেওয়া হয়:
 * script/iframe/ইভেন্ট হ্যান্ডলার/javascript: লিংক বাদ; style শুধু text-align ও রঙ।
 */
export function sanitizeBlogHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ["p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "strike", "mark", "span", "code", "pre", "blockquote", "ul", "ol", "li", "a", "img", "hr", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "colgroup", "col"],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      p: ["style"], h2: ["style"], h3: ["style"], h4: ["style"], li: ["style"],
      span: ["style"], mark: ["style", "data-color"],
      th: ["colspan", "rowspan", "colwidth", "style"], td: ["colspan", "rowspan", "colwidth", "style"], col: ["style", "span"],
      code: ["class"], pre: ["class"],
    },
    allowedStyles: {
      "*": { "text-align": ALIGN, color: COLOR, "background-color": COLOR },
      col: { width: [/^\d{1,4}(\.\d+)?(px|%)$/], "min-width": [/^\d{1,4}(\.\d+)?(px|%)$/] },
    },
    allowedClasses: { code: [/^language-[\w-]+$/], pre: [/^language-[\w-]+$/] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
    transformTags: { a: (tag, attribs) => ({ tagName: tag, attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer nofollow" } }) },
  });
}

/** ট্যাগ বাদ দিয়ে শুধু লেখা (দৈর্ঘ্য যাচাইয়ের জন্য)। */
export const blogPlainText = (html: string) => sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();

/** পড়ার সময় (মিনিট): ~২০০ শব্দ/মিনিট, কমপক্ষে ১। */
export const readingMinutes = (html: string) => Math.max(1, Math.ceil(blogPlainText(html).split(/\s+/).filter(Boolean).length / 200));

/** পুরনো পোস্ট সাধারণ টেক্সট (ট্যাগ ছাড়া) থাকতে পারে — HTML হলে ছেঁকে, নইলে অনুচ্ছেদে ভাঙা HTML বানায়। */
export function blogContentToHtml(content: string) {
  if (/^\s*<(p|h[1-6]|ul|ol|blockquote|table|pre|hr|img|div)\b/i.test(content)) return sanitizeBlogHtml(content);
  const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return content.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`).join("");
}
