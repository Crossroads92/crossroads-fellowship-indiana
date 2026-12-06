-- Add a public resource category; existing assignments remain intact.
INSERT INTO public.resource_categories(name,description,sort_order)
SELECT 'Evangelism','Sharing the gospel and equipping churches to reach their neighbors',7
WHERE NOT EXISTS (SELECT 1 FROM public.resource_categories WHERE lower(name)='evangelism');
