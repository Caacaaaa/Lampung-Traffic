-- Menghapus tulisan "(DEMO)" dari nama lokasi dan melepas penanda demo.
-- Aman dijalankan berulang kali.
UPDATE locations
SET name = TRIM(REGEXP_REPLACE(name, '\s*\(DEMO\)', '', 'gi')),
    demo = 0
WHERE name ILIKE '%(DEMO)%' OR demo = 1;

-- Cek hasilnya:
SELECT id, name, cluster, demo FROM locations ORDER BY id;
