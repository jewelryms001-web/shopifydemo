-- Optional multi-angle model face references (front = imgbb_display_url)
ALTER TABLE "model_faces" ADD COLUMN IF NOT EXISTS "ref_three_quarter_url" TEXT;
ALTER TABLE "model_faces" ADD COLUMN IF NOT EXISTS "ref_side_url" TEXT;
ALTER TABLE "model_faces" ADD COLUMN IF NOT EXISTS "ref_material_url" TEXT;
