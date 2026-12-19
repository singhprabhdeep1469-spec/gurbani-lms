"use client";
import { useState } from "react";

/**
 * Third-party players (YouTube, Vimeo) load only when the learner asks: saves data on slow
 * connections, keeps third-party cookies away until then, and keeps offline pages light.
 */
export function ClickToLoadVideo({ src, title, loadLabel, notice }: { src: string; title: string; loadLabel: string; notice: string }) {
  const [load, setLoad] = useState(false);
  if (load) {
    return <iframe src={`${src}${src.includes("?") ? "&" : "?"}autoplay=1`} title={title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen className="h-full w-full" />;
  }
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center text-white">
      <button type="button" onClick={() => setLoad(true)} className="rounded-md bg-white px-4 py-2 font-medium text-black">
        ▶ {loadLabel}
      </button>
      <p className="max-w-md text-sm">{notice}</p>
    </div>
  );
}
