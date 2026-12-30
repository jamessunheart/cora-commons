"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";

const EarthApp = dynamic(() => import("@/components/EarthApp").then((mod) => mod.EarthApp), {
  ssr: false,
  loading: () => <div className="globe-poster" aria-hidden="true" />,
});

export function AppBoot() {
  useEffect(() => {
    void import("@/components/GlobeCanvas");
  }, []);
  return (
    <>
      <div className="globe-poster" aria-hidden="true" />
      <EarthApp />
    </>
  );
}
