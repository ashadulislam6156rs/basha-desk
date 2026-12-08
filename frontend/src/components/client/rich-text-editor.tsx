"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Code, Code2, Heading2, Heading3, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Pilcrow, Quote,
  Redo2, RemoveFormatting, Strikethrough, Table2, Underline as UnderlineIcon, Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (html: string) => void;
  /** ছবি আপলোড করে URL ফেরত দেয় */
  onUploadImage: (file: File) => Promise<string>;
  placeholder?: string;
  className?: string;
};

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** পুরনো সাধারণ-টেক্সট লেখাকে অনুচ্ছেদ-HTML এ বদলায় (নতুন লেখা সরাসরি HTML)। */
export function contentToHtml(content: string) {
  if (!content || /^\s*<(p|h[1-6]|ul|ol|blockquote|table|pre|hr|img|div)\b/i.test(content)) return content;
  const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return content.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`).join("");
}

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // মাউস ডাউনে ফোকাস হারালে নির্বাচন চলে যায়
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn("grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40", active && "bg-primary/10 text-primary")}
    >
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />;

function Toolbar({ editor, htmlMode, onToggleHtml, onUploadImage }: { editor: Editor; htmlMode: boolean; onToggleHtml: () => void; onUploadImage: Props["onUploadImage"] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      canUndo: e.can().undo(), canRedo: e.can().redo(),
      paragraph: e.isActive("paragraph"), h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"), highlight: e.isActive("highlight"),
      bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), quote: e.isActive("blockquote"), code: e.isActive("code"), link: e.isActive("link"),
      left: e.isActive({ textAlign: "left" }), center: e.isActive({ textAlign: "center" }), right: e.isActive({ textAlign: "right" }),
      table: e.isActive("table"), color: (e.getAttributes("textStyle").color as string | undefined) ?? "#334155",
    }),
  });
  // প্রতিবার নতুন chain: আগের chain ব্যবহার করলে পুরনো selection/state নিয়ে কাজ করে, বাটন কাজ করে না
  const run = () => editor.chain().focus();

  async function pickImage(file: File) {
    if (!IMAGE_TYPES.includes(file.type)) return void toast.error("শুধু JPEG, PNG বা WebP ছবি দেওয়া যাবে");
    if (file.size > 5 * 1024 * 1024) return void toast.error("ছবি ৫ MB এর বেশি হতে পারবে না");
    setUploading(true);
    let url: string;
    try {
      url = await onUploadImage(file);
    } catch (error) {
      toast.error("ছবি আপলোড হয়নি", { description: error instanceof Error && error.message ? error.message : "আবার চেষ্টা করুন।" });
      setUploading(false);
      return;
    }
    try {
      editor.chain().focus().setImage({ src: url, alt: file.name.replace(/\.[^.]+$/, "") }).run();
    } catch (error) {
      toast.error("ছবি লেখায় বসানো যায়নি", { description: error instanceof Error ? error.message : undefined });
    } finally {
      setUploading(false);
    }
  }

  function openLink() {
    setLinkUrl((editor.getAttributes("link").href as string | undefined) ?? "https://");
    setLinkOpen(true);
  }
  function applyLink() {
    const url = linkUrl.trim();
    if (!url || url === "https://") editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    else return void toast.error("লিংক https:// দিয়ে শুরু হতে হবে");
    setLinkOpen(false);
  }

  const off = htmlMode;
  return (
    <div className="border-b bg-muted/30">
      <div className="flex flex-wrap items-center gap-0.5 p-1.5">
        <ToolButton label="পূর্বাবস্থা" disabled={off || !s.canUndo} onClick={() => run().undo().run()}><Undo2 className="size-4" /></ToolButton>
        <ToolButton label="পুনরায় করুন" disabled={off || !s.canRedo} onClick={() => run().redo().run()}><Redo2 className="size-4" /></ToolButton>
        <Divider />
        <ToolButton label="অনুচ্ছেদ" active={s.paragraph} disabled={off} onClick={() => run().setParagraph().run()}><Pilcrow className="size-4" /></ToolButton>
        <ToolButton label="বড় শিরোনাম (H2)" active={s.h2} disabled={off} onClick={() => run().toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></ToolButton>
        <ToolButton label="ছোট শিরোনাম (H3)" active={s.h3} disabled={off} onClick={() => run().toggleHeading({ level: 3 }).run()}><Heading3 className="size-4" /></ToolButton>
        <Divider />
        <ToolButton label="গাঢ়" active={s.bold} disabled={off} onClick={() => run().toggleBold().run()}><Bold className="size-4" /></ToolButton>
        <ToolButton label="ইটালিক" active={s.italic} disabled={off} onClick={() => run().toggleItalic().run()}><Italic className="size-4" /></ToolButton>
        <ToolButton label="আন্ডারলাইন" active={s.underline} disabled={off} onClick={() => run().toggleUnderline().run()}><UnderlineIcon className="size-4" /></ToolButton>
        <ToolButton label="কাটা দাগ" active={s.strike} disabled={off} onClick={() => run().toggleStrike().run()}><Strikethrough className="size-4" /></ToolButton>
        <ToolButton label="হাইলাইট" active={s.highlight} disabled={off} onClick={() => run().toggleHighlight({ color: "#fef08a" }).run()}><Highlighter className="size-4" /></ToolButton>
        <label title="লেখার রং" className={cn("relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-muted", off && "pointer-events-none opacity-40")}>
          <span className="text-sm font-bold leading-none" style={{ color: s.color }}>A</span>
          <span aria-hidden="true" className="absolute bottom-1 h-0.5 w-4 rounded" style={{ backgroundColor: s.color }} />
          <input type="color" aria-label="লেখার রং" value={/^#[0-9a-f]{6}$/i.test(s.color) ? s.color : "#334155"} onChange={(event) => editor.chain().focus().setColor(event.target.value).run()} className="absolute inset-0 cursor-pointer opacity-0" disabled={off} />
        </label>
        <ToolButton label="ফরম্যাটিং মুছুন" disabled={off} onClick={() => run().unsetAllMarks().clearNodes().run()}><RemoveFormatting className="size-4" /></ToolButton>
        <Divider />
        <ToolButton label="বুলেট তালিকা" active={s.bullet} disabled={off} onClick={() => run().toggleBulletList().run()}><List className="size-4" /></ToolButton>
        <ToolButton label="নম্বর তালিকা" active={s.ordered} disabled={off} onClick={() => run().toggleOrderedList().run()}><ListOrdered className="size-4" /></ToolButton>
        <ToolButton label="উদ্ধৃতি" active={s.quote} disabled={off} onClick={() => run().toggleBlockquote().run()}><Quote className="size-4" /></ToolButton>
        <ToolButton label="কোড" active={s.code} disabled={off} onClick={() => run().toggleCode().run()}><Code className="size-4" /></ToolButton>
        <Divider />
        <ToolButton label="বামে" active={s.left} disabled={off} onClick={() => run().setTextAlign("left").run()}><AlignLeft className="size-4" /></ToolButton>
        <ToolButton label="মাঝে" active={s.center} disabled={off} onClick={() => run().setTextAlign("center").run()}><AlignCenter className="size-4" /></ToolButton>
        <ToolButton label="ডানে" active={s.right} disabled={off} onClick={() => run().setTextAlign("right").run()}><AlignRight className="size-4" /></ToolButton>
        <Divider />
        <ToolButton label="লিংক" active={s.link} disabled={off} onClick={openLink}><Link2 className="size-4" /></ToolButton>
        <ToolButton label={uploading ? "ছবি আপলোড হচ্ছে…" : "ছবি যোগ করুন"} disabled={off || uploading} onClick={() => fileRef.current?.click()}><ImagePlus className={cn("size-4", uploading && "animate-pulse")} /></ToolButton>
        <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(",")} hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void pickImage(file); event.currentTarget.value = ""; }} />
        <ToolButton label="টেবিল" active={s.table} disabled={off} onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 className="size-4" /></ToolButton>
        <ToolButton label="আলাদা রেখা" disabled={off} onClick={() => run().setHorizontalRule().run()}><Minus className="size-4" /></ToolButton>
        <button type="button" onClick={onToggleHtml} aria-pressed={htmlMode} className={cn("ml-auto inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground", htmlMode && "bg-primary/10 text-primary")}>
          <Code2 className="size-4" /> HTML
        </button>
      </div>
      {s.table && !htmlMode ? (
        <div className="flex flex-wrap items-center gap-1 border-t px-2 py-1 text-xs">
          <span className="mr-1 text-muted-foreground">টেবিল:</span>
          {([["সারি যোগ", () => run().addRowAfter().run()], ["কলাম যোগ", () => run().addColumnAfter().run()], ["সারি মুছুন", () => run().deleteRow().run()], ["কলাম মুছুন", () => run().deleteColumn().run()], ["টেবিল মুছুন", () => run().deleteTable().run()]] as const).map(([label, action]) => (
            <button key={label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={action} className="rounded border px-2 py-0.5 hover:bg-muted">{label}</button>
          ))}
        </div>
      ) : null}
      {linkOpen ? (
        <div className="flex items-center gap-2 border-t px-2 py-1.5">
          <input autoFocus value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyLink(); } if (event.key === "Escape") setLinkOpen(false); }} placeholder="https://example.com" className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm" aria-label="লিংকের ঠিকানা" />
          <button type="button" onClick={applyLink} className="h-8 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground">প্রয়োগ</button>
          <button type="button" onClick={() => setLinkOpen(false)} className="h-8 rounded-md border px-3 text-xs">বাতিল</button>
        </div>
      ) : null}
    </div>
  );
}

export function RichTextEditor({ value, onChange, onUploadImage, placeholder = "এখানে লিখুন…", className }: Props) {
  const [htmlMode, setHtmlMode] = useState(false);
  const [raw, setRaw] = useState("");
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } } }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Image.configure({ HTMLAttributes: { loading: "lazy" } }),
      Table.configure({ resizable: false }),
      TableRow, TableHeader, TableCell,
      Placeholder.configure({ placeholder }),
    ],
    content: contentToHtml(value),
    editorProps: { attributes: { class: "rich-content min-h-[18rem] px-4 py-3 outline-none", "aria-label": "লেখার বিষয়বস্তু" } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });

  // বাইরে থেকে value বদলালে (যেমন অন্য পোস্ট খুললে) সম্পাদক হালনাগাদ — নিজের টাইপিং এ লুপ হয় না
  useEffect(() => {
    if (editor && !htmlMode && value !== (editor.isEmpty ? "" : editor.getHTML())) editor.commands.setContent(contentToHtml(value), { emitUpdate: false });
  }, [value, editor, htmlMode]);

  function toggleHtml() {
    if (!editor) return;
    if (!htmlMode) { setRaw(editor.isEmpty ? "" : editor.getHTML()); setHtmlMode(true); return; }
    editor.commands.setContent(raw, { emitUpdate: true });
    setHtmlMode(false);
  }

  if (!editor) return <div className={cn("min-h-[22rem] rounded-xl border bg-muted/20", className)} aria-busy="true" />;
  return (
    <div className={cn("overflow-hidden rounded-xl border border-input bg-background focus-within:ring-2 focus-within:ring-ring/40", className)}>
      <Toolbar editor={editor} htmlMode={htmlMode} onToggleHtml={toggleHtml} onUploadImage={onUploadImage} />
      {htmlMode ? (
        <textarea value={raw} onChange={(event) => setRaw(event.target.value)} spellCheck={false} aria-label="HTML কোড" className="block min-h-[18rem] w-full resize-y bg-transparent px-4 py-3 font-mono text-xs leading-6 outline-none" />
      ) : (
        <EditorContent editor={editor} />
      )}
    </div>
  );
}
