import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container-oasis grid min-h-[60vh] place-items-center py-20 text-center">
      <div>
        <div className="eyebrow">404</div>
        <h1 className="mt-3 font-display text-[44px]">Nothing here</h1>
        <p className="mt-2 text-muted-strong">This page or pool does not exist.</p>
        <ButtonLink href="/drops" variant="dark" className="mt-6">
          Explore drops
        </ButtonLink>
      </div>
    </div>
  );
}
