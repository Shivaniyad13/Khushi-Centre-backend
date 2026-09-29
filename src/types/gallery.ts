export interface GalleryImage {
  id: string;
  url: string;
  caption?: string;
}

export interface GalleryData {
  images: GalleryImage[];
}