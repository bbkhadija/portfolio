const ABOUT_PHOTO_FALLBACK = "/images/Img_khadija.png";

export function getAboutPhotoSources(aboutPhotoUrl: string | null) {
  const aboutPhoto = aboutPhotoUrl?.trim();
  return aboutPhoto && aboutPhoto !== ABOUT_PHOTO_FALLBACK
    ? [aboutPhoto, ABOUT_PHOTO_FALLBACK]
    : [ABOUT_PHOTO_FALLBACK];
}
