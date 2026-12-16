
import { fail } from "../../../prototypes/career-search/jobs.mjs";

function docxCheck(file) {
  const end = file.lastIndexOf(Buffer.from("504b0506", "hex"));
  if (end < 0 || end + 22 > file.length) throw Error();
  let p = file.readUInt32LE(end + 16),
    size = 0,
    word = false;
  const entries = file.readUInt16LE(end + 10);
  if (entries > 350) throw Error();
  for (let i = 0; i < entries; i++) {
    if (file.readUInt32LE(p) !== 0x02014b50) throw Error();
    size += file.readUInt32LE(p + 24);
    const n = file.readUInt16LE(p + 28),
      name = file.subarray(p + 46, p + 46 + n).toString();
    if (
      size > 14000000 ||
      name.includes("..") ||
      name.startsWith("/") ||
      name.includes("vbaProject")
    )
      throw Error();
    if (name === "word/document.xml") word = true;
    p += 46 + n + file.readUInt16LE(p + 30) + file.readUInt16LE(p + 32);
  }
  if (!word) throw Error();
}
export async function readResume({ format, content }) {
  const b = Buffer.from(String(content || ""), "base64");
  if (!b.length || b.length > 3000000)
    fail(413, "Choose a PDF, Word document or text file up to 3 MB.");
  let t = "";
  try {
    if (format === "pdf" && b.subarray(0, 5).toString() === "%PDF-") {
      const { getDocumentProxy } = await import("unpdf");
      const doc = await getDocumentProxy(new Uint8Array(b), {
        isEvalSupported: false,
      });
      try {
        if (doc.numPages > 12) throw Error();
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const { items } = await page.getTextContent();
          let last = 0;
          for (const x of items)
            if (typeof x.str === "string") {
              const y = x.transform?.[5] || 0;
              t += (Math.abs(y - last) > 4 ? "\n" : " ") + x.str;
              last = y;
            }
          t += "\n";
        }
      } finally {
        await doc.destroy();
      }
    } else if (format === "docx") {
      docxCheck(b);
      t = (
        await (await import("mammoth")).extractRawText({
          buffer: b,
          externalFileAccess: false,
        })
      ).value;
    } else if (format === "txt" && !b.includes(0)) t = b.toString("utf8");
  } catch {}
  if (t.trim().length < 14)
    fail(
      422,
      "Couldn’t read that résumé. Use a text-based PDF, DOCX or TXT, or paste an example below.",
    );
  return { text: t.replace(/\r/g, "\n").slice(0, 24000) };
}
