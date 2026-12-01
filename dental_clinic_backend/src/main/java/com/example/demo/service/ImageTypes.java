package com.example.demo.service;

import java.util.Arrays;

/** Recognises uploaded pictures from their content, never from what the client claims. */
public final class ImageTypes {
    public static final long MAX_IMAGE_BYTES = 2 * 1024 * 1024;

    private ImageTypes() {}

    /** Checks size and type of an uploaded picture and returns its content type. */
    public static String requireImage(byte[] data) {
        if (data == null || data.length == 0) throw new IllegalArgumentException("The image is empty.");
        if (data.length > MAX_IMAGE_BYTES) throw new IllegalArgumentException("The image must be 2 MB or smaller.");
        return sniff(data);
    }

    /** Only real raster images: JPEG, PNG or WebP. SVG (which can carry scripts) is refused. */
    public static String sniff(byte[] data) {
        if (data.length > 3 && (data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8 && (data[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (data.length > 8 && Arrays.equals(Arrays.copyOf(data, 8),
                new byte[] { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A })) {
            return "image/png";
        }
        if (data.length > 12 && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F'
                && data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P') {
            return "image/webp";
        }
        throw new IllegalArgumentException("Only JPG, PNG or WebP images are accepted.");
    }
}
