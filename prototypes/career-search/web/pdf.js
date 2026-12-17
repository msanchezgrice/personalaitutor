async function pdfDownload(letter = false) {
  try {
    const { PDFDocument, StandardFonts, rgb } = PDFLib,
      j = current(),
      d = currentDraft(),
      doc = await PDFDocument.create(),
      body = await doc.embedFont(StandardFonts.Helvetica),
      bold = await doc.embedFont(StandardFonts.HelveticaBold),
      navy = rgb(0.07, 0.12, 0.24),
      blue = rgb(0.1, 0.24, 0.85),
      muted = rgb(0.26, 0.34, 0.47),
      rule = rgb(0.79, 0.84, 0.92);
    const supported = new Set(body.getCharacterSet()),
      safe = (t) =>
        Array.from(t)
          .map((x) => (supported.has(x.codePointAt(0)) ? x : "?"))
          .join("");
    let p, y;
    function text(t, x, y, size = 12, font = body, color = navy) {
      p.drawText(safe(t), { x, y, font, size, color });
    }
    function page() {
      p = doc.addPage([612, 792]);
      y = 738;
    }
    function write(t, size = 12, font = body, col = navy, gap = 10) {
      let line = "";
      const flush = () => {
        if (y < 79) page();
        text(line, 49, y - size, size, font, col);
        line = "";
        y -= size * 1.45;
      };
      for (const word of safe(t).split(/\s+/)) {
        let next = (line ? line + " " : "") + word;
        if (font.widthOfTextAtSize(next, size) > 510) {
          if (line) flush();
          for (const letter of word) {
            if (font.widthOfTextAtSize(line + letter, size) > 510) flush();
            line += letter;
          }
        } else line = next;
      }
      if (line) flush();
      y -= gap;
    }
    page();
    if (letter) {
      const sender = s.cvName.trim() || d.letter.trim().split(/\n/).pop();
      write(sender, 21, bold, navy, 2);
      if (s.cvContact.trim()) write(s.cvContact, 11, body, muted, 4);
      y -= 10;
      p.drawLine({
        start: { x: 49, y },
        end: { x: 560, y },
        thickness: 1,
        color: rule,
      });
      y -= 18;
      write(
        new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(
          new Date(),
        ),
        11,
        body,
        muted,
        20,
      );
      for (const para of d.letter.trim().split(/\n\s*\n/)) {
        const lines = cleanLines(para);
        if (y < 118 && lines.length > 1) page();
        for (const line of lines) write(line, 12, body, navy, 1);
        y -= 13;
      }
    } else {
      write(s.cvName, 25, bold);
      write(s.cvContact, 11, body, muted, 20);
      write("EXPERIENCE", 11, bold, blue, 12);
      if(s.priorTitle.trim()||record().profile.role!=="Work experience")write(s.priorTitle.trim()||record().profile.role, 16, bold);
      write(s.cvCompany + "   |   " + s.cvDates, 11, body, muted, 12);
      for (let t of cleanLines(d.resume)) write("•  " + t, 12, body, navy, 8);
      if (s.cvOther.trim()) {
        y -= 14;
        write("ADDITIONAL BACKGROUND", 11, bold, blue, 10);
        for (let t of cleanLines(s.cvOther)) write(t, 12, body, navy, 6);
      }
    }
    const blob = new Blob([await doc.save()], { type: "application/pdf" }),
      a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download =
      (letter ? "Cover-letter" : "Resume") +
      "-" +
      j.company.replace(/[^a-zA-Z0-9]+/g, "-") +
      ".pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast("PDF downloaded");
  } catch {
    toast("PDF unavailable. Download your notes instead.");
  }
}
