import Image from "next/image";
import type { ReactNode } from "react";

/** Full-bleed atmospheric page header shared by every content page. */
export function PageHero({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** @deprecated all page heroes are dark now */
  dark?: boolean;
}) {
  return (
    <section className="relative isolate overflow-hidden border-b border-line">
      <div aria-hidden className="absolute inset-0 -z-10 opacity-70">
        <Image src="/assets/atmosphere/vault.svg" alt="" fill sizes="100vw" unoptimized className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/70 to-background/20" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-background" />
      </div>
      <div className="container-oasis py-20 sm:py-28">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="mt-5 max-w-4xl font-display text-[48px] leading-[0.95] tracking-[-0.02em] sm:text-[76px]">{title}</h1>
        {description && <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-muted-strong">{description}</p>}
        {children && <div className="mt-9">{children}</div>}
      </div>
    </section>
  );
}

export function ContentSection({ title, children, id }: { title?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="container-oasis mt-20 scroll-mt-28">
      {title && <h2 className="font-display text-[34px] leading-tight sm:text-[44px]">{title}</h2>}
      <div className={title ? "mt-8" : ""}>{children}</div>
    </section>
  );
}
