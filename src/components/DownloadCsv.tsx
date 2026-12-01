"use client";

type Props = {
  filename: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  className?: string;
  label?: string;
};

function escapeCell(value: string | number) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export default function DownloadCsv({
  filename,
  headers,
  rows,
  className,
  label = "Download CSV",
}: Props) {
  function handleDownload() {
    const content = [headers, ...rows]
      .map((row) => row.map(escapeCell).join(","))
      .join("\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <button type="button" className={className} onClick={handleDownload}>
      {label}
    </button>
  );
}
