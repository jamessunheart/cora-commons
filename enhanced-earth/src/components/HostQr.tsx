"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function HostQr({ value }: { value: string }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let live = true;
    QRCode.toDataURL(value, { margin: 1, width: 168, color: { dark: "#1a140c", light: "#f7f1e6" } })
      .then((url) => {
        if (live) setSrc(url);
      })
      .catch(() => {
        if (live) setSrc("");
      });
    return () => {
      live = false;
    };
  }, [value]);

  if (!src) return <p className="fine">Join code ready. QR is drawing.</p>;
  return <img className="host-qr" src={src} alt="QR code for this host join link" width={168} height={168} />;
}
