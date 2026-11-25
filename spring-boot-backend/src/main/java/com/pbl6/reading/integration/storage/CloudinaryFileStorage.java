package com.pbl6.reading.integration.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import java.io.IOException;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("connected")
public class CloudinaryFileStorage implements FileStorage {
    private static final Logger log = LoggerFactory.getLogger(CloudinaryFileStorage.class);

    private final Cloudinary cloudinary;
    private final String folder;

    public CloudinaryFileStorage(
            @Value("${app.cloudinary.cloud-name:}") String cloudName,
            @Value("${app.cloudinary.api-key:}") String apiKey,
            @Value("${app.cloudinary.api-secret:}") String apiSecret,
            @Value("${app.cloudinary.folder:pbl6/pages}") String folder) {
        this.folder = folder;
        this.cloudinary = cloudName.isBlank() || apiKey.isBlank() || apiSecret.isBlank()
            ? null
            : new Cloudinary(ObjectUtils.asMap(
                "cloud_name", cloudName, "api_key", apiKey, "api_secret", apiSecret, "secure", true));
        if (this.cloudinary == null) {
            log.warn("Cloudinary chưa được cấu hình: PDF chỉ được lưu bản local");
        }
    }

    @Override
    public StoredFile upload(byte[] content, String publicId) {
        if (cloudinary == null) {
            throw new StorageException("Dịch vụ lưu trữ Cloudinary chưa được cấu hình");
        }
        try {
            Map<?, ?> result = cloudinary.uploader().upload(content, ObjectUtils.asMap(
                "folder", folder, "public_id", publicId, "resource_type", "image", "overwrite", true));
            return new StoredFile((String) result.get("secure_url"), (String) result.get("public_id"));
        } catch (IOException | RuntimeException exception) {
            throw new StorageException("Không thể tải tệp lên dịch vụ lưu trữ", exception);
        }
    }

    @Override
    public void delete(String publicId) {
        if (cloudinary == null) {
            return;
        }
        try {
            cloudinary.uploader().destroy(publicId, ObjectUtils.asMap("resource_type", "image"));
        } catch (IOException | RuntimeException exception) {
            log.warn("Không xóa được ảnh {} trên Cloudinary", publicId, exception);
        }
    }
}
