-- Public blog likes/loves and comments
CREATE TABLE "blog_reactions" (
  "id" UUID NOT NULL,
  "post_id" UUID NOT NULL,
  "visitor_id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blog_reactions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "blog_reactions_post_id_visitor_id_key" ON "blog_reactions"("post_id", "visitor_id");
CREATE INDEX "blog_reactions_post_id_type_idx" ON "blog_reactions"("post_id", "type");
ALTER TABLE "blog_reactions" ADD CONSTRAINT "blog_reactions_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "blog_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "blog_comments" (
  "id" UUID NOT NULL,
  "post_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "visitor_id" TEXT NOT NULL,
  "hidden" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blog_comments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "blog_comments_post_id_hidden_created_at_idx" ON "blog_comments"("post_id", "hidden", "created_at");
ALTER TABLE "blog_comments" ADD CONSTRAINT "blog_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "blog_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
