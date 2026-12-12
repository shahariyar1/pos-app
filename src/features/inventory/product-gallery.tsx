
"use client";

import { useState } from "react";
import { cloudinaryImageSrcSet, cloudinaryImageUrl } from "@/lib/image";

type GalleryImage = {
  url: string;
  publicId: string;
};

export function ProductGallery({
  name,
  images,
}: {
  name: string;
  images: GalleryImage[];
}) {
  const [selectedImage, setSelectedImage] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-lg bg-muted text-muted-foreground">
        No image available
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <img
        src={cloudinaryImageUrl(images[selectedImage].url, 1200)}
        srcSet={cloudinaryImageSrcSet(images[selectedImage].url, [640, 960, 1200, 1600])}
        sizes="(min-width: 768px) 50vw, 100vw"
        alt={name}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        className="aspect-square w-full rounded-lg bg-muted object-contain"
      />

      <div className="grid grid-cols-4 gap-2">
        {images.map((image, index) => (
          <button
            key={`${image.publicId}-${index}`}
            type="button"
            onClick={() => setSelectedImage(index)}
            className={`overflow-hidden rounded-lg border-2 ${
              selectedImage === index
                ? "border-primary"
                : "border-transparent"
            }`}
          >
            <img
              src={cloudinaryImageUrl(image.url, 160)}
              srcSet={cloudinaryImageSrcSet(image.url, [120, 160, 240])}
              sizes="(min-width: 768px) 12vw, 25vw"
              alt={`${name} ${index + 1}`}
              loading="lazy"
              decoding="async"
              className="aspect-square w-full bg-muted object-cover"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
