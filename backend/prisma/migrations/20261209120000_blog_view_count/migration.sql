-- Public blog view counter
ALTER TABLE "blog_posts" ADD COLUMN "view_count" INTEGER NOT NULL DEFAULT 0;
