CREATE TABLE IF NOT EXISTS "articles" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "author_name" VARCHAR(255) NOT NULL,
    "author_email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20),
    "category" VARCHAR(100) NOT NULL,
    "excerpt" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "image_url" TEXT,
    "document_url" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "articles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "article_likes" (
    "id" TEXT NOT NULL,
    "article_id" TEXT NOT NULL,
    "voter_key" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "article_likes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "article_comments" (
    "id" TEXT NOT NULL,
    "article_id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "article_comments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "article_likes_article_id_voter_key_key"
    ON "article_likes"("article_id", "voter_key");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'article_likes_article_id_fkey'
    ) THEN
        ALTER TABLE "article_likes"
            ADD CONSTRAINT "article_likes_article_id_fkey"
            FOREIGN KEY ("article_id") REFERENCES "articles"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'article_comments_article_id_fkey'
    ) THEN
        ALTER TABLE "article_comments"
            ADD CONSTRAINT "article_comments_article_id_fkey"
            FOREIGN KEY ("article_id") REFERENCES "articles"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
