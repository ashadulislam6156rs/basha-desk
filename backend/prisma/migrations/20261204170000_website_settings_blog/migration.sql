CREATE TYPE "blog_post_status" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "website_settings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "site_name" TEXT NOT NULL DEFAULT 'Basha Desk',
  "tagline" TEXT,
  "logo_url" TEXT,
  "footer_logo_url" TEXT,
  "favicon_url" TEXT,
  "contact_phone" TEXT,
  "contact_email" CITEXT,
  "contact_address" TEXT,
  "contact_hours" TEXT,
  "facebook_url" TEXT,
  "instagram_url" TEXT,
  "linkedin_url" TEXT,
  "youtube_url" TEXT,
  "meta_title" TEXT,
  "meta_description" TEXT,
  "updated_by_id" UUID,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "website_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "website_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "blog_posts" (
  "id" UUID NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "excerpt" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "cover_image_url" TEXT,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "blog_post_status" NOT NULL DEFAULT 'DRAFT',
  "published_at" TIMESTAMPTZ(6),
  "created_by_id" UUID NOT NULL,
  "updated_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "blog_posts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "blog_posts_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "blog_posts_slug_key" ON "blog_posts"("slug");
CREATE INDEX "blog_posts_status_published_at_idx" ON "blog_posts"("status", "published_at");
