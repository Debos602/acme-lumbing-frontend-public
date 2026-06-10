import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    primary: {
      main: '#212c40',   // Dark Navy
      light: '#33435e',
      dark: '#161d2b',
      contrastText: '#ffffff',
    },
    secondary: {
      main: '#C0C0C0',   // Silver
      light: '#d9d9d9',
      dark: '#9a9a9a',
      contrastText: '#212c40',
    },
    background: {
      default: '#f9f9f9',
      paper: '#ffffff',
    },
    text: {
      primary: '#000000',
      secondary: '#777777',
    },
  },
  typography: {
    fontFamily: "'Poppins', 'Roboto', 'Helvetica Neue', Arial, sans-serif",
    h1: { fontWeight: 600 },
    h2: { fontWeight: 600 },
    h3: { fontWeight: 600 },
    h4: { fontWeight: 600 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
    button: {
      textTransform: 'none',
      fontWeight: 500,
    },
  },
  shape: {
    borderRadius: 8,
  },

  custom: {
    drawerWidth: 260,
    sidebarBg:"#212c40",
    headerBg:"#33435e",
    dashboardCardsBg:{
        aiAssistant: "#33435e",
        jobs: "linear-gradient(45deg, #6A7B8B 0%, #849baf 100%)",
        estimates: "linear-gradient(45deg, #6A7B8B 0%, #849baf 100%)",
        calendar: "#33435e",
        contacts: "linear-gradient(90deg, #6A7B8B 0%, #849baf 100%)",
    },
    loginBtnBg:"#212c40",
    loginBtnBgHover:"#33435e"
  },

  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          boxShadow: 'none',
        },
        containedPrimary: {
          color: '#ffffff',
          background: 'linear-gradient(90deg, #212c40 0%, #33435e 100%)',
          '&:hover': {
            background: 'linear-gradient(90deg, #161d2b 0%, #212c40 100%)',
          },
        },
        containedSecondary: {
          color: '#212c40',
          background: 'linear-gradient(90deg, #C0C0C0 0%, #d9d9d9 100%)',
          '&:hover': {
            background: 'linear-gradient(90deg, #9a9a9a 0%, #C0C0C0 100%)',
          },
        },
        outlinedSecondary: {
          border: '1px solid #C0C0C0',
          color: '#C0C0C0',
          '&:hover': {
            border: '1px solid #ffffff',
            color: '#ffffff',
          },
        },
      },
    },
    // MuiCard: {
    //   styleOverrides: {
    //     root: {
    //       borderRadius: 12,
    //       backgroundColor: '#2a3650',
    //       boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.25)',
    //     },
    //   },
    // },
  },
});

export default theme;