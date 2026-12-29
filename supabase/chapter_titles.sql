-- Đổi tên 65 chương sang tiếng Việt dễ đọc. Chạy trong Supabase Dashboard > SQL Editor.
-- Riêng "Khám Phá Sức Mạnh Bản Thân" và "Phật Học Tinh Hoa": tên suy ra từ tên file mp3, hãy nghe thử và sửa nếu sai.
update public.chapters as c
set title = v.title
from (values
  -- 100 Câu nói nổi tiếng của EINSTEIN sẽ thay đổi cuộc đời bạn
  ('7ee6ea6c-fd97-48d1-9f9e-b0b3e0e068d6'::uuid, '100 Câu nói nổi tiếng của EINSTEIN sẽ thay đổi cuộc đời bạn'),
  -- 100 Lời Dạy Của Khổng Tử
  ('18c0107b-f5ac-4a12-bf80-73db5afb87c2'::uuid, '100 Lời Dạy Của Khổng Tử'),
  -- 8 Tố Chất Trí Tuệ Quyết Định Cuộc Đời Người Đàn Ông
  ('417c699b-ac29-41a8-a81a-b62e2db9d280'::uuid, '8 Tố Chất Trí Tuệ Quyết Định Cuộc Đời Người Đàn Ông'),
  -- Bàn Có Năm Chỗ Ngồi
  ('c13cc442-e7af-4598-ad07-446e24256761'::uuid, 'Phần 1'),
  ('9f3a3c6d-4182-4dd0-9411-1ae3eac994bc'::uuid, 'Phần 2'),
  ('72a110c7-9718-4dbf-996a-f4518fe4ca98'::uuid, 'Phần 3'),
  -- Bạn Đắt Giá Bao Nhiêu
  ('023a95c2-9746-4974-ba03-468f1b189ce9'::uuid, 'Bạn Đắt Giá Bao Nhiêu'),
  -- Đời Ngắn Đừng Ngủ Dài
  ('dc2ba4d7-7bbe-41c3-b19e-4a44e8938d54'::uuid, 'Đời Ngắn Đừng Ngủ Dài'),
  -- Khám Phá Sức Mạnh Bản Thân
  ('037e539b-a489-426b-86ff-d288fe94c9b3'::uuid, 'Chương 1: Biết hiểu chính mình'),
  ('b2d3294f-84be-4e3c-81b3-35be916fea91'::uuid, 'Chương 2: Hiểu biết thế giới xung quanh'),
  ('ca40490d-c4f7-4d47-b313-b104d5efab21'::uuid, 'Chương 3: Thức tỉnh sức mạnh bản thân'),
  ('2245d624-3d2c-43bd-8277-e605ca8ec61b'::uuid, 'Lời chào chương trình đọc sách'),
  -- Khéo Ăn Nói Sẽ Có Được Thiên Hạ
  ('66a9587c-7ca7-4a58-8996-a42a84dfae03'::uuid, 'Phần 1'),
  ('d58858e2-f864-475d-b2a6-44f5779a5bc5'::uuid, 'Phần 2'),
  ('c7efe37e-a6f1-4023-823a-d90978689861'::uuid, 'Phần 3'),
  ('55aabe96-3953-437b-b3ad-bbe3e5af115c'::uuid, 'Phần 4'),
  ('2776a0e6-6097-4bbe-9cf8-51227bf38fdd'::uuid, 'Phần 5'),
  ('40bcb507-0965-4ea3-b594-a18392d3b4a2'::uuid, 'Phần 6'),
  ('ab1ccce3-3f7a-4a81-913e-4e4632727cad'::uuid, 'Phần 7'),
  -- Không Tự Khinh Bỉ
  ('ff2cbf6d-4f53-42cd-b98d-13f6ece0e7e1'::uuid, 'Phần 1'),
  ('0d78eba2-7e18-472d-b649-749eed6299c2'::uuid, 'Phần 2'),
  ('c7fff3cb-d176-43b5-adb5-312d9814135f'::uuid, 'Phần 3'),
  ('a8631f36-7b06-4730-95d6-8b6c3d0432ca'::uuid, 'Phần 4'),
  ('d62513fc-f69f-4855-b3fc-34ba2ae37af0'::uuid, 'Phần 5'),
  ('397d9a17-c03c-49fe-b703-b4ea0e8aac3d'::uuid, 'Phần 6'),
  ('143269c4-7d5d-490c-a62d-0ebdb02fb235'::uuid, 'Phần 7'),
  ('f02d0e2b-7ed1-4731-84ea-b8e61a931908'::uuid, 'Phần 8'),
  -- Lối Sống Tối Giản Của Người Nhật
  ('07d42db1-c08b-4f93-bab2-606e1544bd11'::uuid, 'Phần 1'),
  ('4e9900e2-d149-4ef4-801f-aab7da678378'::uuid, 'Phần 2'),
  ('ae45a48f-fb2c-412d-8375-9fd9bb0176a2'::uuid, 'Phần 3'),
  ('4a8a4251-7dcc-4fbe-89a9-fd5f19cff8e8'::uuid, 'Phần 4'),
  ('e3f5b9b7-58d3-4a03-a36a-b1614e39dbba'::uuid, 'Phần 5'),
  ('71c5ac6a-ae01-485e-aacd-d1fe221e9824'::uuid, 'Phần 6'),
  -- Lược Sử Loài Người 1
  ('39c45172-e332-4b6e-bc40-e724c3b163ff'::uuid, 'Phần 1'),
  ('72bd8140-f19e-4286-b8d9-152bc9b3684f'::uuid, 'Phần 2'),
  -- Lý Quang Diệu Bàn Về Cầm Quyền
  ('9fc54a72-9152-4a1f-a56e-515017d179b5'::uuid, 'Phần 1'),
  ('27871b40-7118-43d6-bc54-6a2dad8a164d'::uuid, 'Phần 2'),
  ('307294d3-9794-4064-aa8f-bedaced81576'::uuid, 'Phần 3'),
  -- Phật Học Tinh Hoa- Nguyễn Duy Cần
  ('f60d7bc9-2b05-48e4-92b6-176d25358e80'::uuid, 'Chương 1: Lịch sử Phật Thích Ca'),
  ('f491f6fe-da98-4202-bc90-0977d8f99f2e'::uuid, 'Chương 2: Những điều kiện tinh thần của người học Phật'),
  ('fd1ba51b-b63b-49ea-8f44-5a3acd53086a'::uuid, 'Chương 3: Kinh điển Phật giáo'),
  ('d564ce6b-d4f5-4ac9-b6be-c30758870a3f'::uuid, 'Chương 4: Duyên sinh quan (phần 1)'),
  ('8bbd4c4e-6831-43af-ba6b-152ed6252e3f'::uuid, 'Chương 4: Duyên sinh quan (phần 2)'),
  ('e67038bf-74de-4005-bc20-c1b66370c9b5'::uuid, 'Chương 5: Bình đẳng quan (phần 1)'),
  ('b04e2184-e5ac-4e82-aaf8-ec4c021997ce'::uuid, 'Chương 5: Bình đẳng quan (phần 2)'),
  ('27ac49b0-7741-4445-ab3a-74fe04c657e5'::uuid, 'Phụ lục A'),
  ('17e47db7-6c66-492a-8271-c3faec9150e5'::uuid, 'Phụ lục B'),
  -- Quản lý thời gian
  ('9723ebab-6b62-422b-b557-3053251e26d8'::uuid, 'Quản lý thời gian'),
  -- Sức Mạnh Của Sự Khác Biệt
  ('bc7c3fb5-ed8c-4708-a0ea-45c432606e94'::uuid, 'Sức Mạnh Của Sự Khác Biệt'),
  -- Tôi Đã Làm Giàu Như Thế
  ('8796b922-eb17-47e0-9558-2b72362340e9'::uuid, 'Phần 1'),
  ('17d540f4-bd22-487a-aeee-1ab88b122deb'::uuid, 'Phần 2'),
  ('1bd83c24-fbc6-4404-823a-fc62817658f5'::uuid, 'Phần 3'),
  ('568b7618-d9b3-4ad0-82b6-33d1367140d9'::uuid, 'Phần 4'),
  ('ba64da79-0fd4-4e6e-ad9e-2fd95a34246a'::uuid, 'Phần 5'),
  ('e6aabec6-890a-4868-a0c5-84076bd8b313'::uuid, 'Phần 6'),
  -- Tôi Là Bêtô
  ('a9385fc5-0044-46e0-91af-129d34ac8296'::uuid, 'Tôi Là Bêtô'),
  -- Tôi lựa chọn chính mình
  ('07129181-3dd3-466f-ac63-7ade675edc27'::uuid, 'Phần 1'),
  ('368fa82f-568d-4304-8098-e0108ad3cae0'::uuid, 'Phần 2'),
  ('69808b0b-49b7-453d-8b6a-0a57b21ff025'::uuid, 'Phần 3'),
  ('412e0172-575a-423c-acf2-f19c89835313'::uuid, 'Phần 4'),
  ('ff1708a4-5575-40ac-8f24-321b3c66ec74'::uuid, 'Phần 5'),
  ('7051d7aa-59df-43eb-ad55-62cfeffc6c87'::uuid, 'Phần 6'),
  ('b9c2c674-3448-4658-a86e-ca635afb4a85'::uuid, 'Phần 7'),
  ('cc6663e0-fa04-46d8-9371-17fccc034616'::uuid, 'Phần 8'),
  -- Trí Tuệ Kinh Doanh Và Lý Thuyết Trò Chơi
  ('2aa193b1-5d6a-4214-a7d3-73dabb17f6aa'::uuid, 'Trí Tuệ Kinh Doanh Và Lý Thuyết Trò Chơi')
) as v(id, title)
where c.id = v.id;
