"use client";

import { useEffect, useState } from "react";

export default function QRCode({ url }: { url: string }) {
  const [qrSvg, setQrSvg] = useState("");

  useEffect(() => {
    import("qrcode").then((QRCode) => {
      QRCode.toString(url, {
        type: "svg",
        margin: 1,
        width: 200,
        color: { dark: "#0F172A", light: "#FFFFFF" },
      }).then((svg: string) => setQrSvg(svg));
    });
  }, [url]);

  if (!qrSvg) return <div className="w-[120px] h-[120px] border-2 border-dashed border-fg/30 flex items-center justify-center text-xs text-muted">QR...</div>;

  return (
    <div
      className="inline-block border-2 border-fg p-1 bg-white"
      dangerouslySetInnerHTML={{ __html: qrSvg }}
    />
  );
}
