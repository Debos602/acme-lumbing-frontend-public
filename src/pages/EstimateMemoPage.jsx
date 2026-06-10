import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
    Box,
    Paper,
    Typography,
    Button,
    Grid,
    Divider,
    IconButton,
    CircularProgress,
    Alert,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
} from "@mui/material";
import {
    ArrowBack as ArrowBackIcon,
    Print as PrintIcon,
    Download as DownloadIcon,
    Email as EmailIcon,
} from "@mui/icons-material";
import { format } from "date-fns";
import { getEstimateById } from "../services/api";
import { toast } from "sonner";

const formatCurrency = (amount) => {
    if (!amount && amount !== 0) return "$0.00";
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(amount);
};

const formatDate = (dateStr) => {
    return dateStr ? format(new Date(dateStr), "MMMM dd, yyyy") : "N/A";
};

const EstimateMemoPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [estimate, setEstimate] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchEstimate = async () => {
            try {
                setLoading(true);
                const response = await getEstimateById(id);
                setEstimate(response.data);
            } catch (error) {
                console.error("Error fetching estimate:", error);
                setError("Failed to load estimate details");
                toast.error("Failed to load estimate details");
            } finally {
                setLoading(false);
            }
        };

        if (id) {
            fetchEstimate();
        }
    }, [id]);

    const handlePrint = () => {
        window.print();
    };

    const handleDownload = () => {
        // TODO: Implement PDF download functionality
        toast.info("PDF download feature coming soon!");
    };

    const handleEmail = () => {
        // TODO: Implement email functionality
        toast.info("Email feature coming soon!");
    };

    if (loading) {
        return (
            <Box
                sx={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    height: "50vh",
                }}
            >
                <CircularProgress />
            </Box>
        );
    }

    if (error || !estimate) {
        return (
            <Box sx={{ p: 3 }}>
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error || "Estimate not found"}
                </Alert>
                <Button
                    variant="outlined"
                    startIcon={<ArrowBackIcon />}
                    onClick={() => navigate("/estimates")}
                >
                    Back to Estimates
                </Button>
            </Box>
        );
    }

    // Parse services if they exist
    const services = estimate.services ? JSON.parse(estimate.services) : [];
    const subtotal = services.reduce((sum, service) => sum + (service.price || 0), 0);
    const tax = subtotal * 0.08; // 8% tax rate
    const total = subtotal + tax;

    // Validate and sanitize bidAmount
    const sanitizedBidAmount = (() => {
        const bidAmount = parseFloat(estimate.bidAmount);
        // Check if bidAmount is a valid number and within reasonable range
        if (isNaN(bidAmount) || bidAmount < 0 || bidAmount > 1000000) {
            console.warn('Invalid bidAmount detected:', estimate.bidAmount, 'Using 0 as fallback');
            return 0;
        }
        return bidAmount;
    })();

    return (
        <Box sx={{ p: 3, maxWidth: "8.5in", mx: "auto" }}>
            {/* Header with actions - Hide on print */}
            <Box
                sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    mb: 3,
                    "@media print": {
                        display: "none",
                    },
                }}
            >
                <Button
                    variant="outlined"
                    startIcon={<ArrowBackIcon />}
                    onClick={() => navigate("/estimates")}
                >
                    Back to Estimates
                </Button>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <IconButton
                        onClick={handleEmail}
                        sx={{
                            backgroundColor: "primary.light",
                            color: "primary.main",
                            "&:hover": { backgroundColor: "primary.main", color: "white" },
                        }}
                    >
                        <EmailIcon />
                    </IconButton>
                    <IconButton
                        onClick={handleDownload}
                        sx={{
                            backgroundColor: "secondary.light",
                            color: "secondary.main",
                            "&:hover": { backgroundColor: "secondary.main", color: "white" },
                        }}
                    >
                        <DownloadIcon />
                    </IconButton>
                    <IconButton
                        onClick={handlePrint}
                        sx={{
                            backgroundColor: "success.light",
                            color: "success.main",
                            "&:hover": { backgroundColor: "success.main", color: "white" },
                        }}
                    >
                        <PrintIcon />
                    </IconButton>
                </Box>
            </Box>

            {/* Invoice/Memo Content */}
            <Paper
                sx={{
                    p: 4,
                    backgroundColor: "white",
                    "@media print": {
                        boxShadow: "none",
                        p: 2,
                    },
                }}
            >
                {/* Header */}
                <Box sx={{ mb: 4 }}>
                    <Typography
                        variant="h3"
                        sx={{
                            fontWeight: 700,
                            color: "primary.main",
                            mb: 1,
                            textAlign: "center",
                        }}
                    >
                        ACME Plumbing Services
                    </Typography>
                    <Typography
                        variant="h5"
                        sx={{
                            textAlign: "center",
                            color: "text.secondary",
                            mb: 3,
                        }}
                    >
                        Service Estimate
                    </Typography>
                    <Divider sx={{ mb: 3 }} />
                </Box>

                {/* Estimate Info */}
                <Grid container spacing={3} sx={{ mb: 4 }}>
                    <Grid item xs={12} md={6}>
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
                            Estimate Details
                        </Typography>
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                                <Typography variant="body2" color="text.secondary">
                                    Estimate #:
                                </Typography>
                                <Typography variant="body2" fontWeight={500}>
                                    EST-{estimate.id}
                                </Typography>
                            </Box>
                            <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                                <Typography variant="body2" color="text.secondary">
                                    Date:
                                </Typography>
                                <Typography variant="body2" fontWeight={500}>
                                    {formatDate(estimate.createdAt)}
                                </Typography>
                            </Box>
                            <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                                <Typography variant="body2" color="text.secondary">
                                    Valid Until:
                                </Typography>
                                <Typography variant="body2" fontWeight={500}>
                                    {formatDate(estimate.validUntil)}
                                </Typography>
                            </Box>
                            <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                                <Typography variant="body2" color="text.secondary">
                                    Status:
                                </Typography>
                                <Typography
                                    variant="body2"
                                    fontWeight={500}
                                    sx={{
                                        color:
                                            estimate.status === "accepted"
                                                ? "success.main"
                                                : estimate.status === "rejected"
                                                ? "error.main"
                                                : "warning.main",
                                        textTransform: "capitalize",
                                    }}
                                >
                                    {estimate.status}
                                </Typography>
                            </Box>
                        </Box>
                    </Grid>
                    <Grid item xs={12} md={6}>
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
                            Client Information
                        </Typography>
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <Typography variant="body1" fontWeight={600}>
                                {estimate.leadName || estimate.client?.name || "N/A"}
                            </Typography>
                            {estimate.client?.email && (
                                <Typography variant="body2" color="text.secondary">
                                    {estimate.client.email}
                                </Typography>
                            )}
                            {estimate.client?.phoneNumber && (
                                <Typography variant="body2" color="text.secondary">
                                    {estimate.client.phoneNumber}
                                </Typography>
                            )}
                            {estimate.address && (
                                <Typography variant="body2" color="text.secondary">
                                    {estimate.address}
                                </Typography>
                            )}
                        </Box>
                    </Grid>
                </Grid>

                {/* Project Description */}
                {estimate.scope && (
                    <Box sx={{ mb: 4 }}>
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
                            Project Description
                        </Typography>
                        <Paper sx={{ p: 2, backgroundColor: "grey.50" }}>
                            <Typography variant="body1">{estimate.scope}</Typography>
                        </Paper>
                    </Box>
                )}

                {/* Services Table */}
                {services.length > 0 && (
                    <Box sx={{ mb: 4 }}>
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
                            Services & Pricing
                        </Typography>
                        <TableContainer component={Paper} variant="outlined">
                            <Table>
                                <TableHead>
                                    <TableRow sx={{ backgroundColor: "grey.50" }}>
                                        <TableCell sx={{ fontWeight: 600 }}>Service</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Description</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            Price
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {services.map((service, index) => (
                                        <TableRow key={index}>
                                            <TableCell>{service.name || "Service"}</TableCell>
                                            <TableCell>
                                                {service.description || "No description"}
                                            </TableCell>
                                            <TableCell align="right">
                                                {formatCurrency(service.price)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Box>
                )}

                {/* Pricing Summary */}
                <Box sx={{ mb: 4 }}>
                    <Grid container>
                        <Grid item xs={12} md={8}></Grid>
                        <Grid item xs={12} md={4}>
                            <Paper sx={{ p: 2, backgroundColor: "grey.50" }}>
                                <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
                                    <Typography variant="body2">Subtotal:</Typography>
                                    <Typography variant="body2">
                                        {services.length > 0 ? formatCurrency(subtotal) : formatCurrency(estimate.bidAmount)}
                                    </Typography>
                                </Box>
                                {services.length > 0 && (
                                    <>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
                                            <Typography variant="body2">Tax (8%):</Typography>
                                            <Typography variant="body2">
                                                {formatCurrency(tax)}
                                            </Typography>
                                        </Box>
                                        <Divider sx={{ my: 1 }} />
                                        <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                                            <Typography variant="h6" fontWeight={600}>
                                                Total:
                                            </Typography>
                                            <Typography variant="h6" fontWeight={600} color="primary.main">
                                                {formatCurrency(total)}
                                            </Typography>
                                        </Box>
                                    </>
                                )}
                                {services.length === 0 && (
                                    <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                                        <Typography variant="h6" fontWeight={600}>
                                            Total Estimate:
                                        </Typography>
                                        <Typography variant="h6" fontWeight={600} color="primary.main">
                                            {formatCurrency(estimate.bidAmount)}
                                        </Typography>
                                    </Box>
                                )}
                            </Paper>
                        </Grid>
                    </Grid>
                </Box>

                {/* Terms and Conditions */}
                <Box sx={{ mb: 4 }}>
                    <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
                        Terms & Conditions
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        • This estimate is valid for 30 days from the date issued.
                        <br />
                        • All work will be performed in accordance with local building codes and regulations.
                        <br />
                        • Payment is due upon completion of work unless other arrangements have been made.
                        <br />
                        • Additional charges may apply for work not specified in this estimate.
                        <br />
                        • We guarantee our workmanship for 1 year from completion date.
                    </Typography>
                </Box>

                {/* Footer */}
                <Divider sx={{ mb: 3 }} />
                <Box sx={{ textAlign: "center" }}>
                    <Typography variant="body2" color="text.secondary">
                        Thank you for choosing ACME Plumbing Services
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Contact us: (555) 123-4567 | info@acmeplumbing.com
                    </Typography>
                </Box>
            </Paper>
        </Box>
    );
};

export default EstimateMemoPage;
