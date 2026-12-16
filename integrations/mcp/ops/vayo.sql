-- Complete the original VAYØ column set for the single-owner deployment.
alter table vayo_joao.folder
  add column icon text,
  add column updated_at timestamptz not null default now(),
  add column user_id text not null default 'owner' check(user_id='owner'),
  add column is_shared boolean not null default false,
  add column default_view text not null default 'list' check(default_view in ('list','grid','canvas'));
alter table vayo_joao.item
  alter column source set default 'web',
  alter column url drop not null,
  alter column description drop not null,
  add column type text not null default 'link' check(type in ('link','color','image','video')),
  add column color text,
  add column favicon_url text,
  add column og_image_url text,
  add column summary text,
  add column mime_type text,
  add column file_size integer,
  add column width integer,
  add column height integer,
  add column original_filename text,
  add column grid_sort_order integer not null default 0,
  add column canvas_x real,
  add column canvas_y real,
  add column canvas_width real,
  add column canvas_height real,
  add column canvas_z_index integer not null default 0;
-- The app supports explicit Copy to folder. MCP saves are serialized per URL.
drop index vayo_joao.item_url;
create index item_url on vayo_joao.item(url);
create index idx_item_folder_grid_sort on vayo_joao.item(folder_id,grid_sort_order);
create index idx_item_folder_canvas_z on vayo_joao.item(folder_id,canvas_z_index);

grant usage on schema vayo_joao to vayo_site;
grant select, insert, update, delete on vayo_joao.folder,vayo_joao.item to vayo_site;
create policy browser_folders on vayo_joao.folder for all to vayo_site using (user_id='owner') with check (user_id='owner');
create policy browser_items on vayo_joao.item for all to vayo_site using (true) with check (true);
alter policy app_item_read on vayo_joao.item using (type='link');
alter policy app_item_edit on vayo_joao.item using (type='link') with check(type='link');
alter policy app_item_add on vayo_joao.item with check(type='link');
