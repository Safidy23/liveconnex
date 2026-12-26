-- Autorise les fichiers audio (rubrique Musique). Le reste du bucket est inchangé.
update storage.buckets
set allowed_mime_types = allowed_mime_types || array['audio/mpeg', 'audio/mp4', 'audio/ogg']
where id = 'message-attachments'
  and not allowed_mime_types @> array['audio/mpeg'];
