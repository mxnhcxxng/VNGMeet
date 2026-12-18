-- Room thumbnails: free photos from Unsplash (Unsplash License, https://unsplash.com/license;
-- Unsplash+ images excluded), cropped 960x600 and compressed to WebP (~76 KB each), served
-- from the public Supabase Storage bucket 'room-thumbs'. One update per room name: the same
-- name in several offices (New York, Dubai, Taipei) shares one picture.
-- Files are cached for a year: bump ?v= after replacing a picture.

begin;

-- Keep the old links in the DB too (rollback file: rollback_room_thumbnails.sql).
create table if not exists meeting_room_thumbnail_backup as
  select id, name, office, thumbnail_link, now() as backed_up_at
  from meeting_room_metadata;
-- Backup only: no policies, so anon/authenticated keys see nothing (service role still can).
alter table meeting_room_thumbnail_backup enable row level security;

-- source: https://images.unsplash.com/photo-1517502884422-41eaead166d4
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/2332.webp?v=1' where trim(name) = '2332';
-- source: https://images.unsplash.com/photo-1584003564911-a7a321c84e1c
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/amsterdam.webp?v=1' where trim(name) = 'Amsterdam';
-- source: https://images.unsplash.com/photo-1504115582042-a7c0f7d29cd6
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/athens.webp?v=1' where trim(name) = 'Athens';
-- source: https://images.unsplash.com/photo-1575917649705-5b59aaa12e6b
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/atlanta.webp?v=1' where trim(name) = 'Atlanta';
-- source: https://images.unsplash.com/photo-1724906019868-93ad2c79414f
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/atrium.webp?v=1' where trim(name) = 'Atrium';
-- source: https://images.unsplash.com/photo-1604999333679-b86d54738315
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/bali.webp?v=1' where trim(name) = 'Bali';
-- source: https://images.unsplash.com/photo-1697130383976-38f28c444292
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/bangalore.webp?v=1' where trim(name) = 'Bangalore';
-- source: https://images.unsplash.com/photo-1688680437050-d2cddf4f20b2
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/barcelona.webp?v=1' where trim(name) = 'Barcelona';
-- source: https://images.unsplash.com/photo-1614555383820-941c466f1b52
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/beijing.webp?v=1' where trim(name) = 'Beijing';
-- source: https://images.unsplash.com/photo-1599946347371-68eb71b16afc
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/berlin.webp?v=1' where trim(name) = 'Berlin';
-- source: https://images.unsplash.com/photo-1568650436496-a2a288c7be3f
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/broadway.webp?v=1' where trim(name) = 'Broadway';
-- source: https://images.unsplash.com/photo-1553913861-c0fddf2619ee
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/cairo.webp?v=1' where trim(name) = 'Cairo';
-- source: https://images.unsplash.com/photo-1605470207062-b72b5cbe2a87
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/cambridge.webp?v=1' where trim(name) = 'Cambridge';
-- source: https://images.unsplash.com/photo-1610530531437-b49fbb2692bc
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/columbus-circle.webp?v=1' where trim(name) = 'Columbus Circle';
-- source: https://images.unsplash.com/photo-1602780374996-8c6499ce7420
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/cornell.webp?v=1' where trim(name) = 'Cornell';
-- source: https://images.unsplash.com/photo-1581097543550-b3cbe2e6ea6e
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/dc.webp?v=1' where trim(name) = 'DC';
-- source: https://images.unsplash.com/photo-1732827503735-511f7ccd187e
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/da-nang.webp?v=1' where trim(name) = 'Da Nang';
-- source: https://images.unsplash.com/photo-1497366811353-6870744d04b2
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/demo-meeting.webp?v=1' where trim(name) = 'Demo Meeting';
-- source: https://images.unsplash.com/photo-1700901742651-6b353164caf3
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/doha.webp?v=1' where trim(name) = 'Doha';
-- source: https://images.unsplash.com/photo-1512453979798-5ea266f8880c
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/dubai.webp?v=1' where trim(name) = 'Dubai';
-- source: https://images.unsplash.com/photo-1699465924373-131dc878dab7
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/durham.webp?v=1' where trim(name) = 'Durham';
-- source: https://images.unsplash.com/photo-1676471049029-f93852da351d
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/everest.webp?v=1' where trim(name) = 'Everest';
-- source: https://images.unsplash.com/photo-1431540015161-0bf868a2d407
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/fa-meeting.webp?v=1' where trim(name) = 'FA Meeting';
-- source: https://images.unsplash.com/photo-1571624436279-b272aff752b5
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/fd.webp?v=1' where trim(name) = 'FD';
-- source: https://images.unsplash.com/photo-1731119347526-a51ad22763cd
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/fansipan.webp?v=1' where trim(name) = 'Fansipan';
-- source: https://images.unsplash.com/photo-1633022326182-1b36700bc49a
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/geneva.webp?v=1' where trim(name) = 'Geneva';
-- source: https://images.unsplash.com/photo-1613131145282-9476375618e1
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/ha-noi.webp?v=1' where trim(name) = 'Ha Noi';
-- source: https://images.unsplash.com/photo-1558422719-d6982435e4e4
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/hangzhou.webp?v=1' where trim(name) = 'Hangzhou';
-- source: https://images.unsplash.com/photo-1767339054790-2748307f0d3f
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/harvard.webp?v=1' where trim(name) = 'Harvard';
-- source: https://images.unsplash.com/photo-1505852679233-d9fd70aff56d
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/hawaii.webp?v=1' where trim(name) = 'Hawaii';
-- source: https://images.unsplash.com/photo-1760885236691-82c20c72be8e
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/helsinki.webp?v=1' where trim(name) = 'Helsinki';
-- source: https://images.unsplash.com/photo-1507941097613-9f2157b69235
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/hong-kong.webp?v=1' where trim(name) = 'Hong Kong';
-- source: https://images.unsplash.com/photo-1742644349414-11b2dd184284
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/incheon.webp?v=1' where trim(name) = 'Incheon';
-- source: https://images.unsplash.com/photo-1679239108020-aca50acd5f00
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/jakarta.webp?v=1' where trim(name) = 'Jakarta';
-- source: https://images.unsplash.com/photo-1754193397408-74e932fc3788
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/kentucky.webp?v=1' where trim(name) = 'Kentucky';
-- source: https://images.unsplash.com/photo-1581351721010-8cf859cb14a4
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/las-vegas.webp?v=1' where trim(name) = 'Las Vegas';
-- source: https://images.unsplash.com/photo-1601779436248-4c269c0a0793
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/liverpool.webp?v=1' where trim(name) = 'Liverpool';
-- source: https://images.unsplash.com/photo-1602087594298-706ccc894bfd
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/lyon.webp?v=1' where trim(name) = 'Lyon';
-- source: https://images.unsplash.com/photo-1518118014377-ce94f3eae7af
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/macos.webp?v=1' where trim(name) = 'MacOS';
-- source: https://images.unsplash.com/photo-1555331446-0ff637678740
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/macau.webp?v=1' where trim(name) = 'Macau';
-- source: https://images.unsplash.com/photo-1588016291784-258be6d6f022
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/madrid.webp?v=1' where trim(name) = 'Madrid';
-- source: https://images.unsplash.com/photo-1724135869739-6055627ba5df
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/manchester.webp?v=1' where trim(name) = 'Manchester';
-- source: https://images.unsplash.com/photo-1598258710957-db8614c2881e
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/manila.webp?v=1' where trim(name) = 'Manila';
-- source: https://images.unsplash.com/photo-1545044846-351ba102b6d5
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/melbourne.webp?v=1' where trim(name) = 'Melbourne';
-- source: https://images.unsplash.com/photo-1569758267239-d08deb78bb1a
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/mumbai.webp?v=1' where trim(name) = 'Mumbai';
-- source: https://images.unsplash.com/photo-1611348524140-53c9a25263d6
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/nairobi.webp?v=1' where trim(name) = 'Nairobi';
-- source: https://images.unsplash.com/photo-1496588152823-86ff7695e68f
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/new-york.webp?v=1' where trim(name) = 'New York';
-- source: https://images.unsplash.com/photo-1643841368344-b17f212732df
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/nottingham.webp?v=1' where trim(name) = 'Nottingham';
-- source: https://images.unsplash.com/photo-1433757741270-94a3bcadc2f3
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/oslo.webp?v=1' where trim(name) = 'Oslo';
-- source: https://images.unsplash.com/photo-1612563958093-2c3bcfbd8760
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/oxford.webp?v=1' where trim(name) = 'Oxford';
-- source: https://images.unsplash.com/photo-1502602898657-3e91760cbb34
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/paris.webp?v=1' where trim(name) = 'Paris';
-- source: https://images.unsplash.com/photo-1552465011-b4e21bf6e79a
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/pattaya.webp?v=1' where trim(name) = 'Pattaya';
-- source: https://images.unsplash.com/photo-1551418843-01c6b62e864d
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/phuket.webp?v=1' where trim(name) = 'Phuket';
-- source: https://images.unsplash.com/photo-1552832230-c0197dd311b5
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/rome.webp?v=1' where trim(name) = 'Rome';
-- source: https://images.unsplash.com/photo-1521019795854-14e15f600980
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/sai-gon.webp?v=1' where trim(name) = 'Sai Gon';
-- source: https://images.unsplash.com/photo-1501594907352-04cda38ebc29
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/san-francisco.webp?v=1' where trim(name) = 'San Francisco';
-- source: https://images.unsplash.com/photo-1645918899630-85e2f3132a84
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/sao-paulo.webp?v=1' where trim(name) = 'Sao Paulo';
-- source: https://images.unsplash.com/photo-1549092196-6f877d6b54bb
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/seattle.webp?v=1' where trim(name) = 'Seattle';
-- source: https://images.unsplash.com/photo-1760000843601-2070baed2478
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/seoul.webp?v=1' where trim(name) = 'Seoul';
-- source: https://images.unsplash.com/photo-1627484986972-e544190b8abb
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/shanghai.webp?v=1' where trim(name) = 'Shanghai';
-- source: https://images.unsplash.com/photo-1522614288668-a697127e9b21
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/shenzhen.webp?v=1' where trim(name) = 'Shenzhen';
-- source: https://images.unsplash.com/photo-1719290227108-ea72b5728ec7
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/silicon-valley.webp?v=1' where trim(name) = 'Silicon Valley';
-- source: https://images.unsplash.com/photo-1595290429614-88ba93221dba
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/singapore.webp?v=1' where trim(name) = 'Singapore';
-- source: https://images.unsplash.com/photo-1681782421891-5088f13466ec
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/stanford.webp?v=1' where trim(name) = 'Stanford';
-- source: https://images.unsplash.com/photo-1775503297997-adf956aa347a
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/stockholm.webp?v=1' where trim(name) = 'Stockholm';
-- source: https://images.unsplash.com/photo-1624138784614-87fd1b6528f8
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/sydney.webp?v=1' where trim(name) = 'Sydney';
-- source: https://images.unsplash.com/photo-1598935898639-81586f7d2129
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/taipei.webp?v=1' where trim(name) = 'Taipei';
-- source: https://images.unsplash.com/photo-1500990702037-7620ccb6a60a
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/tel-aviv.webp?v=1' where trim(name) = 'Tel Aviv';
-- source: https://images.unsplash.com/photo-1548182880-8b7b2af2caa2
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/times-square.webp?v=1' where trim(name) = 'Times Square';
-- source: https://images.unsplash.com/photo-1513407030348-c983a97b98d8
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/tokyo.webp?v=1' where trim(name) = 'Tokyo';
-- source: https://images.unsplash.com/photo-1507992781348-310259076fe0
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/toronto.webp?v=1' where trim(name) = 'Toronto';
-- source: https://images.unsplash.com/photo-1647655806923-e8202f4f2b8c
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/vancouver.webp?v=1' where trim(name) = 'Vancouver';
-- source: https://images.unsplash.com/photo-1558271736-cd043ef2e855
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/venice.webp?v=1' where trim(name) = 'Venice';
-- source: https://images.unsplash.com/photo-1560264401-b76ed96f3134
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/vmeet-room-soution-testing.webp?v=1' where trim(name) = 'Vmeet Room Soution Testing';
-- source: https://images.unsplash.com/photo-1534469650761-fce6cc26ac0d
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/wall-street.webp?v=1' where trim(name) = 'Wall Street';
-- source: https://images.unsplash.com/photo-1579586337278-3befd40fd17a
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/wearos.webp?v=1' where trim(name) = 'WearOS';
-- source: https://images.unsplash.com/photo-1547586696-ea22b4d4235d
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/windows.webp?v=1' where trim(name) = 'Windows';
-- source: https://images.unsplash.com/photo-1581080632898-203b873de5df
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/yale.webp?v=1' where trim(name) = 'Yale';
-- source: https://images.unsplash.com/photo-1515832730975-869da433df66
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/yangoon.webp?v=1' where trim(name) = 'Yangoon';
-- source: https://images.unsplash.com/photo-1601840698423-4a31d1a66653
update meeting_room_metadata set thumbnail_link = 'https://uaibsnqnnutqonveusui.supabase.co/storage/v1/object/public/room-thumbs/zurich.webp?v=1' where trim(name) = 'Zurich';

commit;
