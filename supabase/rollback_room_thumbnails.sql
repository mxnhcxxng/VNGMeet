-- Rollback for update_room_thumbnails.sql: restores every room's thumbnail_link to the
-- MyVNG wiki link it had on 2026-12-18 (snapshot taken before the update). Matched by id.

begin;

update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/0a6fecba64add6e565962fa749fbad87.jpg' where id = '7f4b3ffb-a7c8-4ed0-9ff7-8bc87f60ff19';  -- campus / 2332
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/cda26262a438a5e986af3e206394f11a.jpeg' where id = '05749f40-14ca-4698-91a8-5d9aa59d7539';  -- campus / Amsterdam
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/b0ce1491a33d3091378f4e5f063ba417.jpeg' where id = 'ab677702-f28a-423c-87c1-d0ea555baa44';  -- campus / Athens
update meeting_room_metadata set thumbnail_link = null where id = '1741bce3-75fd-48da-ad39-1306d92bfc2a';  -- campus / Atrium
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/f9305b8c00b35421a45bc877b45b0db0.jpeg' where id = 'a6bdea0c-8229-4c9b-bcc5-5f0d1bb5d328';  -- campus / Bangalore
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/890df8853f6e0df6186eb7447d2ef510.jpeg' where id = '0c7ad318-3e29-4b36-9e41-933e8251f2d1';  -- campus / Barcelona
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/239d4f17bb25d18204918c149d435635.jpg' where id = 'fff0d96c-14e0-4fa9-9d6e-497d125bf1a6';  -- campus / Beijing
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/87c2bb81bb05d3a4d226b2963606ee2a.jpeg' where id = '87e14d8f-85e6-4dfa-be79-45abd0cfcf92';  -- campus / Berlin
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/9a97948e2e9f4354e94d199890e6709a.jpeg' where id = 'b8895583-d199-4193-a879-3909483065d8';  -- campus / Cambridge
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/4b10173c33b011687d2a36d9566a0cd6.jpg' where id = '5b137ca1-bd72-4707-ac7a-d56c67f8a778';  -- campus / Cornell
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/55d91439280881884d9724bcc7a75c29.jpg' where id = '89e08fa1-cb26-4c5d-a1e9-7c1ebe460673';  -- campus / Da Nang
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/f27172a5994511a6cf4bc7b9a74b865f.jpg' where id = 'c2811fb8-9bb3-4aff-a50f-17bb6a5953c8';  -- campus / DC
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/1e5a1cf8503e2acefcc1e3fbd90d759e.jpeg' where id = 'd82f160f-f01c-4ab4-8741-5f343f90486e';  -- campus / Doha
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1706080206994-458d8638-9cd0-4555-b6ab-b81f4a06395f.jpg' where id = 'bedf2774-2fc3-4edb-a9b2-0ecdd15e2ae4';  -- campus / Dubai
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/8f1dfc2a-600b-4d4c-9b2e-6794ef485800.jpg' where id = '49e34523-13be-49b9-b29a-571ba88c8130';  -- campus / Durham
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/0417e3dc31c8b2c688267855b1844828.png' where id = '4fc9d5f9-7bf6-48aa-ad7b-3b39c0393987';  -- campus / Ha Noi
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/ae4d10f2-1c5a-41b2-9305-9aeba01c1fd2.jpg' where id = '62ff4f6e-27ce-4e22-9951-3c73e3ecbeb4';  -- campus / Hangzhou
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/2acbf2940a6ef96609cc0dfea6a7c07f.jpg' where id = 'cf07791d-8b88-4d19-b9e8-f322e0bb8ec6';  -- campus / Harvard
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/44b6f97b-a408-47cb-bddf-4b6b6a3834e6.jpg' where id = '667fe496-2972-4d20-8321-bf56ba3d2bb9';  -- campus / Helsinki
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/b12a14eca0e1fcb68ce6512d3e23543f.jpg' where id = '333935df-bc74-4540-8f4d-483918701b44';  -- campus / Jakarta
update meeting_room_metadata set thumbnail_link = null where id = 'fe58fe61-3ce9-4770-a6d1-9eee9394b5b6';  -- campus / Las Vegas
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/6bff4b5ce450263819c3573b2f1968e9.jpeg' where id = 'c9baeaac-acad-45cb-b308-945cf8ff54d4';  -- campus / Liverpool
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/0e0d4cd90854976dec4369d213fde61d.png' where id = '5597778d-91b4-4182-9170-70a996be2b77';  -- campus / Lyon
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/f3dda11dfc3a198b962c6e3d423a0ca3.jpeg' where id = '1de439d7-18ca-430f-ad1d-8a9d9c10929f';  -- campus / Madrid
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/ca670ab050b21489c3d5945884e9f2bc.jpeg' where id = '425e7f90-3bf8-4ae3-8c25-ddfa23dd2e85';  -- campus / Manchester
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/afc894d460c65bf6caac941f18868cef.jpg' where id = 'e5f3e5ee-9a53-4eeb-94df-bc1689cedcc2';  -- campus / Manila
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/6fba76e3defc82b048969fc3626e13e3.jpg' where id = 'a20fc306-5c4d-498f-b3a7-8a4f8a883617';  -- campus / Melbourne
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/99c0b63aeed106724f341d2e63b24224.jpg' where id = 'f618c73b-a5b9-4362-80d4-c8ed9400f341';  -- campus / Mumbai
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/352c5286-d3e3-459f-a50a-0e0d0c37ccc1.jpg' where id = '8e627751-9c99-4bad-bfd7-fd884fa88797';  -- campus / Nairobi
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/c77ba0a535f11fcad8cbe9aad66f3d48.jpg' where id = 'fd813f43-10ab-4040-a871-b243f6acff43';  -- campus / New York
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/d1e54d57760284d0fbaae1e5f83fd653.jpg' where id = 'c7e6bb09-334d-4944-a46e-51349527e691';  -- campus / Nottingham
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/05413f14-f33d-4984-a125-7d421017c691.jpg' where id = '6fe504a4-9f80-4f9c-bbe4-21bb4530baf0';  -- campus / Oslo
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/aafb9766bed52e95f789f3f2ead8dae6.jpg' where id = 'b733b620-3774-4297-921a-7b42a61a6165';  -- campus / Oxford
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/bb6cf5936cec3e84fa03d102a538bfc2.jpeg' where id = '3ee07885-3e3d-4eb2-8665-0b0747dd812e';  -- campus / Paris
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/9c0548ef427b9e09dd5616659c1a3309.jpeg' where id = '6a28c6ea-98d5-4d09-b133-548546c2e052';  -- campus / Rome
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/459cbb59cbc3b959df47b1aea23a6f46.jpg' where id = '460f002c-24d8-49f5-9006-4f9983250c5f';  -- campus / Sai Gon
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/175fb1fc675b2742ea8aef4f97fc2979.jpg' where id = '5b4e2985-90a0-430b-99ef-d80d918345df';  -- campus / San Francisco
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/61fff0408110f355457047a7e5d73201.jpg' where id = '220c2939-6105-49d0-866c-7befba688206';  -- campus / Sao Paulo
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/d6adf439387b4ef8f2fa59fc942e0a57.jpg' where id = '3a83b713-f8b1-42c1-bf23-cfdca31d558b';  -- campus / Seattle
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/020a361d3f0b192d72c176629457ac68.jpeg' where id = '82f702a4-4ac5-4c42-aec9-d4d61a2d9e92';  -- campus / Seoul
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/927818ba0ebdfee01b5068937755b078.jpeg' where id = '7efb89ab-0b10-4005-bc95-1ab31b28eecd';  -- campus / Shanghai
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1715164978403-e7a9a1c6-a008-4b1b-8ddc-75d27fd36b6f.jpg' where id = '881ceb13-6599-446a-aaa6-3eac3a3d593d';  -- campus / Shenzhen
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/22602dd720a630d6728d8f4ec902264d.jpg' where id = '63603907-ce28-4929-9725-d0f9ab3f5789';  -- campus / Silicon Valley
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/29bfe61f11dd545ccc79df9f4799bb45.jpg' where id = 'b432b8cc-759c-4a77-9278-fc870aa5f201';  -- campus / Singapore
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/aad9e84f3e4345e754383d8dbe6f9092.jpg' where id = '8ce64600-786e-41bb-ac91-8ab263e0cfa5';  -- campus / Stanford
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/f93a8e0b-5424-41e0-87cc-d509a6e3f95b.jpg' where id = '28aa8584-5848-4b27-884a-7f270028e9f6';  -- campus / Stockholm
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/963d6577d8a8ead25a9cd51229717585.jpg' where id = 'd69d76fb-f8fe-4022-ba3c-f7e9aa857c41';  -- campus / Sydney
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1706080445315-5065deca-8e89-4c50-8157-82e4e2ef195d.jpg' where id = '78dfcee4-fce2-4ac3-b574-f9379c9163c1';  -- campus / Taipei
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/9d1025f2f62eeb6c68e13e30c7868b17.jpg' where id = '71045343-aa20-401a-876b-9fc3aa7a6d11';  -- campus / Tel Aviv
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/c500534dc27b14e4d127cb20205f96d1.jpg' where id = '3ff4eb77-8994-4881-93c3-dba67045173b';  -- campus / Tokyo
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/176e8fe6066f9248c1ac3519315aa035.jpeg' where id = '683f0763-9ea6-4ddb-ba26-10e8226f60a6';  -- campus / Toronto
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/d182335d7a77818117a66d3e7a7dc736.jpeg' where id = '00191ee5-38eb-4af2-8ebf-c3e5b91eba41';  -- campus / Vancouver
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/16f23db9b3857ffdeabd4163e33de019.jpeg' where id = '77356fec-d9e8-411e-a1f7-3e7af821972a';  -- campus / Venice
update meeting_room_metadata set thumbnail_link = null where id = '2a888729-0466-403e-bc1c-aecdc4acd7c3';  -- campus / Vmeet Room Soution Testing
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/5d4ec152021d338168a3640ea8b7d7f3.jpg' where id = 'fd1ed057-3eaa-4aa0-9931-329cd3e6de24';  -- campus / Yale
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/4372d5b9226f1e01db4fc7ce0d78b572.jpg' where id = '87c387b6-bf2e-4475-bdef-771d9f945b1a';  -- campus / Yangoon
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/0a0c3dff05c247b998470b46ac2103e3.jpeg' where id = 'd0d57f37-3d74-4c75-ba59-8bf5bdc7b7c3';  -- campus / Zurich
update meeting_room_metadata set thumbnail_link = null where id = '950a9ef6-d68e-443c-a81d-9bff0214f4b4';  -- demomeeting / Demo Meeting
update meeting_room_metadata set thumbnail_link = null where id = 'e7ce0599-30ef-4804-a4af-ede9fd22ae05';  -- fameeting / FA Meeting
update meeting_room_metadata set thumbnail_link = null where id = 'c161d730-2c68-483d-9953-f60a41fb31a7';  -- fdmeeting / FD
update meeting_room_metadata set thumbnail_link = null where id = '549d036e-d113-473f-bc54-acfcf5746b1f';  -- meetingroom / Hong Kong
update meeting_room_metadata set thumbnail_link = null where id = 'cf1734b4-f78b-4948-8b25-61ef8c73104b';  -- meetingroom / Macau
update meeting_room_metadata set thumbnail_link = null where id = 'cf186d89-88cf-4b6b-9178-b7e3267c2598';  -- meetingroom / Pattaya
update meeting_room_metadata set thumbnail_link = null where id = 'ba4ba035-e934-48f8-bc59-bd2c5979e06d';  -- meetingroom / Phuket
update meeting_room_metadata set thumbnail_link = null where id = '99b54f25-41ec-4ade-835b-3428b5de03eb';  -- meetingroom / Taipei
update meeting_room_metadata set thumbnail_link = null where id = '3fd49249-05f1-4e3a-b245-a30ae0c9653e';  -- newdc / MacOS
update meeting_room_metadata set thumbnail_link = null where id = '6c622f9a-b4f7-4cd7-ba02-142a2f3c56f7';  -- newdc / WearOS
update meeting_room_metadata set thumbnail_link = null where id = 'c8aa1a60-c41a-43cc-88a8-c086abd56a50';  -- newdc / Windows
update meeting_room_metadata set thumbnail_link = null where id = 'a43eac24-5d62-4450-a61b-006e933e18fc';  -- sala / Broadway
update meeting_room_metadata set thumbnail_link = null where id = 'cb191edd-9b24-4dcc-b144-7c4c4bdd6808';  -- sala / Columbus Circle
update meeting_room_metadata set thumbnail_link = null where id = '138ecc2d-f071-4da1-9292-03864a7069fe';  -- sala / Times Square
update meeting_room_metadata set thumbnail_link = null where id = '4b14d3a6-62dd-47fa-8731-83858dbf5c0c';  -- sala / Wall Street
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702895184675-f3b933ad-975b-43ab-a9e4-594082e976ce.jpg' where id = '4d7897af-d898-483f-a691-d2565b85d627';  -- tnr / Atlanta
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702895229870-5a009138-7d1a-4615-b1bc-edc7997a5292.jpg' where id = 'c15ebbb5-a65f-4ed1-b791-09bc8eeef616';  -- tnr / Bali
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702895317121-548549bb-f8f7-41a3-8a8a-23477d42678d.jpg' where id = '1c09a732-a80d-465b-bfda-4f245c061c5e';  -- tnr / Cairo
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702895358768-1e8c4d13-bebe-47a5-9281-25c51254d5ba.jpg' where id = '2068d94b-6ba8-41c1-82a1-fcd12491f55e';  -- tnr / Dubai
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702895384889-22ca9748-36cb-4016-a123-22c28e87eb8b.jpeg' where id = '240b0099-3d81-4fb8-9649-727b83b9823b';  -- tnr / Everest
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702896078151-f64cd94b-468b-4f2c-b406-1d6a7b66893b.jpg' where id = '2267cd4e-9816-4dbe-9b49-e8f87b32d674';  -- tnr / Fansipan
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702896099286-7105de74-7c71-44a3-8448-cc2094ed621c.png' where id = '766dd011-4a26-4d99-9d9f-82339843e242';  -- tnr / Geneva
update meeting_room_metadata set thumbnail_link = null where id = '706e3e51-1b75-420c-90ac-4f15cc31f1ec';  -- tnr / Hawaii
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702896116012-3d653512-0375-4f18-8bed-198ceb35b39a.jpg' where id = '45b30cf0-445e-4316-adc8-1f32d9d2375f';  -- tnr / Incheon
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702896137934-3e8aedcb-d195-452a-8eb0-bf463c424d6c.jpeg' where id = '2610a44e-e1a2-406f-a079-79f33917e80f';  -- tnr / Kentucky
update meeting_room_metadata set thumbnail_link = 'https://static.vng.vn/myvng/wiki/prod/attachment-1702896219998-a275e4c8-5d64-44ad-9bf4-68789a4cfe53.jpg' where id = 'eda53404-74fe-4706-8c0d-8af17baf3d1b';  -- tnr / New York

commit;
