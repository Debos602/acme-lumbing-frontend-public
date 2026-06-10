import axios from "axios";

export const uploadImageToCloudinary = async (
    file,
    uploadUrl,
    cloudName,
    onUploadProgress
) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "ml_default"); // Default unsigned upload preset
    formData.append("cloud_name", cloudName);

    try {
        const response = await axios.post(uploadUrl, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
            onUploadProgress: (progressEvent) => {
                const percentCompleted = Math.round(
                    (progressEvent.loaded * 100) / progressEvent.total
                );
                onUploadProgress(percentCompleted);
            },
        });
        return response.data.secure_url; // Return the secure URL of the uploaded image
    } catch (error) {
        console.error("Error uploading to Cloudinary:", error);
        throw error;
    }
};