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
    FormControlLabel,
    Switch,
    LinearProgress,
    Divider,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import LocationOnIcon from "@mui/icons-material/LocationOn";
import CalendarTodayIcon from "@mui/icons-material/CalendarToday";
import PersonIcon from "@mui/icons-material/Person";
import { fetchUserProfile, updateUserProfile } from "../services/api";
import PageHeader from "../components/common/PageHeader";
import { useAuth } from "../hooks/useAuth";
import useGPSLocation from "../hooks/useGPSLocation";
import LocationMap from "../components/common/LocationMap";
import { useLoadScript } from "@react-google-maps/api";
import { formatLocationToDms } from "../utils/locationHelpers";
import { toggleLiveTracking, updateLocation } from "../services/api";
import { useSocket } from "../contexts/SocketContext";
import GoogleCalendarSettings from "../components/profile/GoogleCalendarSettings";
import { uploadImageToCloudinary } from "../utils/cloudinaryUpload";

const CLOUDINARY_UPLOAD_URL = import.meta.env.VITE_CLOUDINARY_UPLOAD_URL;
const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;

const ProfilePage = () => {
    const { user, updateUserData } = useAuth();
    const {
        isConnected,
        connectionError,
        isLocationSharing,
        locationError,
        startLocationSharing,
        stopLocationSharing,
        updateLocation: socketUpdateLocation,
    } = useSocket();

    const fileInputRef = useRef(null);

    const [formData, setFormData] = useState({
        name: "",
        email: "",
        phoneNumber: "",
        profileImageURL: "",
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);
    const [isGpsTrackingEnabled, setIsGpsTrackingEnabled] = useState(false);
    const [imageUploadProgress, setImageUploadProgress] = useState(0);
    const [isUploadingImage, setIsUploadingImage] = useState(false);

    const { location, error: gpsError } = useGPSLocation(
        isGpsTrackingEnabled,
        socketUpdateLocation
    );

    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    });

    // Effect to handle location updates and push to backend
    useEffect(() => {
        if (isGpsTrackingEnabled && location) {
            const sendLocationUpdate = async () => {
                try {
                    await updateLocation(location.latitude, location.longitude);
                    console.log(
                        `Location updated on backend: Lat ${location.latitude}, Lng ${location.longitude}`
                    );
                } catch (error) {
                    console.error(
                        "Failed to update location on backend:",
                        error
                    );
                }
            };

            sendLocationUpdate();
        }
    }, [isGpsTrackingEnabled, location]);

    useEffect(() => {
        const loadUserProfile = async () => {
            try {
                setLoading(true);
                const response = await fetchUserProfile();

                console.log("Fetched user profile:", response);

                if (response && response.data) {
                    setFormData({
                        name: response.data.user?.name || "",
                        email: response.data.user?.email || "",
                        phoneNumber: response.data.user?.phoneNumber || "",
                        profileImageURL: response.data.user?.profileImageURL || "",
                    });
                    if (
                        response.data.user?.isLiveTrackingEnabled !== undefined
                    ) {
                        setIsGpsTrackingEnabled(
                            response.data.user.isLiveTrackingEnabled
                        );
                    }
                }
            } catch (error) {
                console.error("Error loading user profile:", error);
                setError("Failed to load user profile. Please try again.");

                // Fallback to user context data if API fails
                if (user) {
                    setFormData({
                        name: user.name || "",
                        email: user.email || "",
                        phoneNumber: user.phoneNumber || user.phone || "",
                        profileImageURL: user.profileImageURL || "",
                    });
                    if (user.isLiveTrackingEnabled !== undefined) {
                        setIsGpsTrackingEnabled(user.isLiveTrackingEnabled);
                    }
                }
            } finally {
                setLoading(false);
            }
        };

        loadUserProfile();
    }, [user]);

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
            setFormData((prev) => ({ ...prev, profileImageURL: imageUrl }));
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

            await updateUserProfile(formData);
            setSuccess(true);

            if (updateUserData) {
                const updatedUserContextData = {
                    ...user,
                    ...formData,
                };
                updateUserData(updatedUserContextData);
            }

            setTimeout(() => {
                setSuccess(false);
            }, 3000);
        } catch (error) {
            console.error("Error updating user profile:", error);
            setError("Failed to update user profile. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const getInitials = (name) => {
        if (!name) return "G";
        return name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase();
    };

    const handleGpsToggleChange = async (event) => {
        const isChecked = event.target.checked;
        setIsGpsTrackingEnabled(isChecked);

        try {
            await toggleLiveTracking(isChecked);
            console.log(
                `Live tracking ${
                    isChecked ? "enabled" : "disabled"
                } on backend.`
            );

            if (isChecked) {
                startLocationSharing();
            } else {
                stopLocationSharing();
            }
        } catch (error) {
            console.error("Failed to toggle live tracking on backend:", error);
            setIsGpsTrackingEnabled(!isChecked);
        }
    };

    if (loading) {
        return (
            <Box>
                <PageHeader title="Profile Settings" />
                <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
                    <CircularProgress />
                </Box>
            </Box>
        );
    }

    return (
        <Box>
            <PageHeader title="Profile Settings" />

            {/* Global Alerts */}
            {error && (
                <Alert severity="error" sx={{ mb: 3 }}>
                    {error}
                </Alert>
            )}

            {success && (
                <Alert severity="success" sx={{ mb: 3 }}>
                    Profile updated successfully!
                </Alert>
            )}

            {/* Contact Information Section */}
            <Paper elevation={2} sx={{ mb: 3 }}>
                <Box sx={{ p: 3 }}>
                    <Box sx={{ display: "flex", alignItems: "center", mb: 3 }}>
                        <PersonIcon sx={{ mr: 1, color: "primary.main" }} />
                        <Typography variant="h6" fontWeight={600}>
                            Contact Information
                        </Typography>
                    </Box>
                    
                    <Divider sx={{ mb: 3 }} />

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
                                src={formData.profileImageURL}
                                sx={{
                                    width: 100,
                                    height: 100,
                                    bgcolor: "primary.main",
                                    fontSize: "2rem",
                                }}
                            >
                                {getInitials(formData.name)}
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
                                {formData.name || "Your Name"}
                            </Typography>
                            <Typography variant="body1" color="text.secondary">
                                Profile
                            </Typography>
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

                    <form onSubmit={handleSubmit}>
                        <Grid container spacing={3}>
                            <Grid item xs={12} md={6}>
                                <TextField
                                    fullWidth
                                    label="Full Name"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleChange}
                                    variant="outlined"
                                />
                            </Grid>

                            <Grid item xs={12} md={6}>
                                <TextField
                                    fullWidth
                                    label="Email"
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    variant="outlined"
                                />
                            </Grid>

                            <Grid item xs={12} md={6}>
                                <TextField
                                    fullWidth
                                    label="Cell Phone Number"
                                    name="phoneNumber"
                                    value={formData.phoneNumber}
                                    onChange={handleChange}
                                    variant="outlined"
                                />
                            </Grid>

                            <Grid item xs={12}>
                                <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                                    <Button
                                        type="submit"
                                        variant="contained"
                                        color="primary"
                                        disabled={saving || isUploadingImage}
                                        sx={{ px: 4, py: 1.2 }}
                                    >
                                        {saving
                                            ? "Saving..."
                                            : isUploadingImage
                                            ? "Uploading Image..."
                                            : "Save Changes"}
                                    </Button>
                                </Box>
                            </Grid>
                        </Grid>
                    </form>
                </Box>
            </Paper>

            {/* Location Settings Section */}
            <Paper elevation={2} sx={{ mb: 3 }}>
                <Box sx={{ p: 3 }}>
                    <Box sx={{ display: "flex", alignItems: "center", mb: 3 }}>
                        <LocationOnIcon sx={{ mr: 1, color: "primary.main" }} />
                        <Typography variant="h6" fontWeight={600}>
                            Location Settings
                        </Typography>
                    </Box>
                    
                    <Divider sx={{ mb: 3 }} />

                    <FormControlLabel
                        control={
                            <Switch
                                checked={isGpsTrackingEnabled}
                                onChange={handleGpsToggleChange}
                                name="gpsTrackingEnabled"
                                color="primary"
                            />
                        }
                        label="Enable Live GPS Tracking"
                        sx={{ mb: 2 }}
                    />

                    <Box sx={{ mb: 2 }}>
                        <Typography
                            variant="body2"
                            color={isConnected ? "success.main" : "error.main"}
                            sx={{ mb: 1 }}
                        >
                            Socket: {isConnected ? "Connected" : "Disconnected"}
                        </Typography>
                        
                        {isGpsTrackingEnabled && (
                            <Typography
                                variant="body2"
                                color={
                                    isLocationSharing
                                        ? "success.main"
                                        : "warning.main"
                                }
                                sx={{ mb: 1 }}
                            >
                                Location Sharing:{" "}
                                {isLocationSharing ? "Active" : "Inactive"}
                            </Typography>
                        )}
                        
                        {connectionError && (
                            <Typography variant="body2" color="error.main" sx={{ mb: 1 }}>
                                Connection Error: {connectionError}
                            </Typography>
                        )}
                        
                        {locationError && (
                            <Typography variant="body2" color="error.main">
                                Location Error: {locationError}
                            </Typography>
                        )}
                    </Box>

                    {isGpsTrackingEnabled && (
                        <Box sx={{ mt: 3 }}>
                            <Typography variant="subtitle1" fontWeight={500} sx={{ mb: 2 }}>
                                Live Location:
                            </Typography>
                            
                            {gpsError ? (
                                <Typography variant="body2" color="error">
                                    Error: {gpsError}
                                </Typography>
                            ) : location ? (
                                <Box sx={{ mb: 2 }}>
                                    <Typography variant="body2" sx={{ mb: 1 }}>
                                        <strong>Decimal:</strong> {location.latitude}, {location.longitude}
                                    </Typography>
                                    <Typography variant="body2">
                                        <strong>DMS:</strong>{" "}
                                        {formatLocationToDms(location.latitude, location.longitude).latitudeDms},{" "}
                                        {formatLocationToDms(location.latitude, location.longitude).longitudeDms}
                                    </Typography>
                                </Box>
                            ) : (
                                <Typography variant="body2" color="text.secondary">
                                    Fetching location...
                                </Typography>
                            )}

                            {location && isLoaded && !loadError && (
                                <Box sx={{ mt: 2 }}>
                                    <LocationMap
                                        latitude={location.latitude}
                                        longitude={location.longitude}
                                        isLoaded={isLoaded}
                                    />
                                </Box>
                            )}

                            {loadError && (
                                <Typography variant="body2" color="error" sx={{ mt: 2 }}>
                                    Error loading map: {loadError.message}
                                </Typography>
                            )}

                            {!isLoaded && !loadError && isGpsTrackingEnabled && (
                                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                                    Loading map...
                                </Typography>
                            )}
                        </Box>
                    )}
                </Box>
            </Paper>

            {/* Google Calendar Integration Section */}
            <Paper elevation={2}>
                <Box sx={{ p: 3 }}>
                    <Box sx={{ display: "flex", alignItems: "center", mb: 3 }}>
                        <CalendarTodayIcon sx={{ mr: 1, color: "primary.main" }} />
                        <Typography variant="h6" fontWeight={600}>
                            Calendar Setting
                        </Typography>
                    </Box>
                    
                    <Divider sx={{ mb: 3 }} />
                    
                    <GoogleCalendarSettings />
                </Box>
            </Paper>
        </Box>
    );
};

export default ProfilePage;