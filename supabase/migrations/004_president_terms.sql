-- Ticket 1-8: canonical presidency years and drop the comma before FSC / Jr.

UPDATE presidents SET name = replace(name, ', FSC', ' FSC') WHERE name LIKE '%, FSC%';
UPDATE presidents SET name = replace(name, ', Jr.', ' Jr.') WHERE name LIKE '%, Jr.%';
UPDATE artifacts SET owner_name = replace(owner_name, ', FSC', ' FSC') WHERE owner_name LIKE '%, FSC%';
UPDATE artifacts SET owner_name = replace(owner_name, ', Jr.', ' Jr.') WHERE owner_name LIKE '%, Jr.%';

UPDATE presidents SET name = 'Br. Rafael S. Donato FSC', service = '1991 - 1994' WHERE id = 1;
UPDATE presidents SET name = 'Br. Gus Boquer FSC', service = '1994 - 1999' WHERE id = 2;
UPDATE presidents SET name = 'Br. Andrew B. Gonzalez FSC', service = '1978 - 1991' WHERE id = 3;
UPDATE presidents SET name = 'Br. Rolando V. Dizon FSC', service = '1998 - 2003' WHERE id = 4;
UPDATE presidents SET name = 'Br. Armin A. Luistro FSC', service = '2004 - 2010' WHERE id = 6;
UPDATE presidents SET name = 'Dr. Carmelita R. Quebengco', service = '2003 - 2004' WHERE id = 7;
UPDATE presidents SET name = 'Br. Geminiano M. Buenaventura FSC', service = '2016 - 2019' WHERE id = 8;
UPDATE presidents SET name = 'Br. Francisco "Sockie" dela Rosa VI FSC', service = '2019 - 2024' WHERE id = 9;
UPDATE presidents SET name = 'Br. Iñigo Riola FSC', service = '2024 - present' WHERE id = 10;
