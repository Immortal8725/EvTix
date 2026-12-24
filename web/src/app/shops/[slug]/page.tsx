import { Suspense } from "react";
import { ShopStorefront } from "@/components/shop-storefront";

export default async function ShopDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl py-10 text-sm text-muted">Loading shop…</div>}>
      <ShopStorefront slug={slug} />
    </Suspense>
  );
}
