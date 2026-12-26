-- The first common templates (0003) in Hebrew, unless a system admin has renamed them. Spaces' own copies stay as they are.
UPDATE events_templates SET settings = json_set(settings, '$.title', 'על האש')
 WHERE space_id IS NULL AND json_extract(settings, '$.title') = 'BBQ';
UPDATE events_templates SET name = 'על האש, לפי מספר האנשים'
 WHERE space_id IS NULL AND name = 'Shared BBQ, price per person';
UPDATE events_templates SET name = 'על האש, מחיר קבוע למשפחה'
 WHERE space_id IS NULL AND name = 'Shared BBQ, fixed price';
UPDATE events_templates SET name = 'על האש, כל משפחה מביאה'
 WHERE space_id IS NULL AND name = 'Bring-your-own BBQ';
