import React, { useState, useEffect, useRef } from "react";
import {
    Box,
    Typography,
    Paper,
    TextField,
    Button,
    Grid,
    Avatar,
    CircularProgress,
    Alert,
    LinearProgress,
    Divider,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import {
    fetchCompanyProfile,
    updateCompanyProfile, // Changed from updateCompanySettings
} from "../services/api";
import PageHeader from "../components/common/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { uploadImageToCloudinary } from "../utils/cloudinaryUpload";

const CLOUDINARY_UPLOAD_URL = import.meta.env.VITE_CLOUDINARY_UPLOAD_URL;
const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;

const CompanySettingsPage = () => {
    const { user, updateUserData } = useAuth(); // Added useAuth
    const [formData, setFormData] = useState({
        name: "",
        address: "",
        phoneNumber: "",
        email: "",
        website: "",
        companyLogoUrl: "", // Added companyLogoUrl
    });
    const [initialFormData, setInitialFormData] = useState({ // Added initialFormData
        name: "",
        address: "",
        phoneNumber: "",
        email: "",
        website: "",
        companyLogoUrl: "", // Added companyLogoUrl
    });
    const fileInputRef = useRef(null); // Added fileInputRef
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);
    const [isUploadingImage, setIsUploadingImage] = useState(false); // Added isUploadingImage
    const [imageUploadProgress, setImageUploadProgress] = useState(0); // Added imageUploadProgress

    useEffect(() => {
        const loadCompanySettings = async () => {
            try {
                setLoading(true);
                const response = await fetchCompanyProfile();
                console.log("Company Profile Response:", response);
                if (response && response.success && response.data) {
                    const fetchedData = {
                        name: response.data.name || "",
                        address: response.data.address || "",
                        phoneNumber: response.data.phoneNumber || "",
                        email: response.data.email || "",
                        website: response.data.website || "",
                        companyLogoUrl: response.data.companyLogoUrl || "", // Added companyLogoUrl
                    };
                    setFormData(fetchedData);
                    setInitialFormData(fetchedData); // Set initialFormData here
                } else {
                    throw new Error("Invalid response format");
                }
            } catch (error) {
                console.error("Error loading company settings:", error);
                setError("Failed to load company settings. Please try again.");
            } finally {
                setLoading(false);
            }
        };

        loadCompanySettings();
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleFileChange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        setIsUploadingImage(true);
        setError(null);

        try {
            const imageUrl = await uploadImageToCloudinary(
                file,
                CLOUDINARY_UPLOAD_URL,
                CLOUDINARY_CLOUD_NAME,
                (progress) => {
                    setImageUploadProgress(progress);
                }
            );
            setFormData((prev) => ({ ...prev, companyLogoUrl: imageUrl }));
            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);
        } catch (uploadError) {
            console.error("Error uploading image:", uploadError);
            setError("Failed to upload image. Please try again.");
        } finally {
            setIsUploadingImage(false);
            setImageUploadProgress(0);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            setSaving(true);
            setError(null);
            setSuccess(false);
            
            const changedData = {};
            for (const key in formData) {
                if (formData[key] !== initialFormData[key]) {
                    changedData[key] = formData[key];
                }
            }
            // Ensure companyLogoUrl is always included if it has changed
            if (formData.companyLogoUrl !== initialFormData.companyLogoUrl) {
                changedData.companyLogoUrl = formData.companyLogoUrl;
            }

            if (Object.keys(changedData).length === 0) {
                setSuccess(true); // Or a different message like "No changes to save"
                setError("No changes detected to save.");
                setTimeout(() => {
                    setSuccess(false);
                    setError(null);
                }, 3000);
                setSaving(false);
                return;
            }

            console.log("Sending changed data:", changedData);
            await updateCompanyProfile(changedData); // Send only changed data
            setSuccess(true);
            setInitialFormData(formData); // Update initialFormData after successful save

            // Update AuthContext
            if (user && updateUserData) {
                const updatedUser = {
                    ...user,
                    company: {
                        ...user.company,
                        ...formData,
                        companyLogoUrl: formData.companyLogoUrl, // Ensure companyLogoUrl is updated in context
                    }
                };
                updateUserData(updatedUser);
            }

            setTimeout(() => {
                setSuccess(false);
            }, 3000);
        } catch (error) {
            console.error("Error updating company settings:", error);
            setError("Failed to update company settings. Please try again.");
            if (error.response?.data?.message) {
                setError(error.response.data.message); // Display specific backend errors
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <Box>
            <PageHeader title="Company Settings" />

            {loading ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
                    <CircularProgress />
                </Box>
            ) : (
                <Paper elevation={2} sx={{ mb: 3 }}> {/* Applied consistent styling and padding for better layout */}
                    <Box sx={{ p: 3 }}> {/* Added padding to the inner Box */}
                        {error && (
                            <Alert severity="error" sx={{ mb: 3 }}>
                                {error}
                            </Alert>
                        )}

                        {success && (
                            <Alert severity="success" sx={{ mb: 3 }}>
                                Company settings updated successfully!
                            </Alert>
                        )}

                        <form onSubmit={handleSubmit}>
                            <Box sx={{ display: "flex", alignItems: "center", mb: 4 }}>
                                <Box
                                    sx={{
                                        position: "relative",
                                        width: 100,
                                        height: 100,
                                        mr: 3,
                                        "&:hover .edit-overlay": {
                                            opacity: 1,
                                        },
                                    }}
                                >
                                    <Avatar
                                        src={formData.companyLogoUrl}
                                        sx={{
                                            width: 100,
                                            height: 100,
                                            bgcolor: "primary.main",
                                            fontSize: "2rem",
                                        }}
                                    >
                                        {formData.name ? formData.name[0].toUpperCase() : "C"}
                                    </Avatar>
                                    <Box
                                        className="edit-overlay"
                                        sx={{
                                            position: "absolute",
                                            top: 0,
                                            left: 0,
                                            width: "100%",
                                            height: "100%",
                                            borderRadius: "50%",
                                            backgroundColor: "rgba(0, 0, 0, 0.5)",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            opacity: 0,
                                            transition: "opacity 0.3s",
                                            cursor: "pointer",
                                        }}
                                        onClick={() => fileInputRef.current.click()}
                                    >
                                        <input
                                            type="file"
                                            hidden
                                            ref={fileInputRef}
                                            onChange={handleFileChange}
                                            accept="image/*"
                                        />
                                        <EditIcon sx={{ color: "white", fontSize: "2rem" }} />
                                    </Box>
                                </Box>
                                <Box>
                                    <Typography variant="h5" fontWeight={500}>
                                        {formData.name || "Company Name"}
                                    </Typography>
                                    {/* <Typography variant="body1" color="text.secondary">
                                        Company Logo
                                    </Typography> */}
                                </Box>
                            </Box>

                            {isUploadingImage && (
                                <Box sx={{ width: "100%", mb: 3 }}>
                                    <LinearProgress
                                        variant="determinate"
                                        value={imageUploadProgress}
                                    />
                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                        sx={{ mt: 1 }}
                                    >
                                        Uploading image: {imageUploadProgress.toFixed(0)}%
                                    </Typography>
                                </Box>
                            )}

                            <Grid container spacing={3}>
                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        label="Company Name"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                    />
                                </Grid>

                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        label="Company Address"
                                        name="address"
                                        value={formData.address}
                                        onChange={handleChange}
                                        multiline
                                        rows={3}
                                    />
                                </Grid>

                                <Grid item xs={12} md={6}>
                                    <TextField
                                        fullWidth
                                        label="Business Phone"
                                        name="phoneNumber"
                                        value={formData.phoneNumber}
                                        onChange={handleChange}
                                    />
                                </Grid>

                                <Grid item xs={12} md={6}>
                                    <TextField
                                        fullWidth
                                        label="Business Email"
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                    />
                                </Grid>

                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        label="Website"
                                        name="website"
                                        value={formData.website}
                                        onChange={handleChange}
                                        placeholder="https://example.com"
                                    />
                                </Grid>

                                <Grid
                                    item
                                    xs={12}
                                    sx={{
                                        display: "flex",
                                        justifyContent: "flex-end",
                                    }}
                                >
                                    <Button
                                        type="submit"
                                        variant="contained"
                                        color="primary"
                                        disabled={saving || isUploadingImage}
                                    >
                                        {saving
                                            ? "Saving..."
                                            : isUploadingImage
                                            ? "Uploading Image..."
                                            : "Save Changes"}
                                    </Button>
                                </Grid>
                            </Grid>
                        </form>
                    </Box> {/* Closing tag for the added Box */}
                </Paper>
            )}
        </Box>
    );
};

export default CompanySettingsPage;
