import Image from "next/image";

import { branding } from "@/lib/branding";

type BrandLockupProps = {
  className?: string;
};

export function BrandLockup({ className = "" }: BrandLockupProps) {
  return (
    <div className={`flex w-full flex-col items-center ${className}`.trim()}>
      <div className="flex w-full flex-col items-center text-center">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.42em] text-amber-200/90">
          {branding.officialCollegeName}
        </p>
        <div className="mt-4">
          <Image
            src={branding.logos.college}
            alt={branding.altText.collegeLogo}
            width={320}
            height={320}
            priority
            className="h-auto w-48 select-none object-contain drop-shadow-[0_22px_40px_rgba(0,0,0,0.35)] sm:w-56 md:w-60"
          />
        </div>
        <div className="mt-5 space-y-1.5">
          <h2 className="text-3xl font-semibold tracking-[0.24em] text-white sm:text-4xl">
            {branding.systemName}
          </h2>
          <p className="text-sm font-medium uppercase tracking-[0.34em] text-amber-300/90 sm:text-[0.92rem]">
            {branding.subtitle}
          </p>
        </div>
      </div>

      <div className="mt-5 flex w-full max-w-[15rem] items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-left shadow-[0_14px_28px_rgba(0,0,0,0.18)] backdrop-blur">
        <Image
          src={branding.logos.amber}
          alt={branding.altText.amberLogo}
          width={72}
          height={72}
          className="h-9 w-9 shrink-0 select-none object-contain"
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-100">
            Powered by {branding.secondaryBrandName}.
          </p>
        </div>
      </div>
    </div>
  );
}
