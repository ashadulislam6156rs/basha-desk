-- প্রোফাইল ছবি: private blob এর key (users = tenant staff, platform_users = platform team)
ALTER TABLE "users" ADD COLUMN "avatar_key" TEXT;
ALTER TABLE "platform_users" ADD COLUMN "avatar_key" TEXT;
