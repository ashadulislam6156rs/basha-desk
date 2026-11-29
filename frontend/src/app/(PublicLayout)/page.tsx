import { BrandLogo } from "@/components/server/brand-logo";
import { PageContainer } from "@/components/server/page-container";

export default function PublicHomePage() {
  return (
    <PageContainer className="flex min-h-screen items-center justify-center py-12">
      <section className="max-w-xl text-center">
        <BrandLogo priority className="mx-auto w-64" />
        <p className="mt-8 text-lg text-muted-foreground">
          Property &amp; rental management, built for Bangladesh.
        </p>
      </section>
    </PageContainer>
  );
}
