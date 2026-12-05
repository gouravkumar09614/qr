"use strict";

/* =========================================
   CONFIGURATION
========================================= */

const GOOGLE_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbzM3WoVdEIhp2vL6rJxBPdJRG00BjgRag6R8RouNeFlXdwv-OD0ikZ34UvNAh2g8jI-Vg/exec";

const SITE_URL = "https://gouravkumar09614.github.io/qr/";

/* =========================================
   GLOBAL VARIABLES
========================================= */

let currentUPILink = "";
let currentShareLink = "";
let currentRecordId = "";
let currentCanvas = null;
let currentQRDataURL = "";

/* =========================================
   DOM ELEMENTS
========================================= */

const elements = {
    form: document.getElementById("inputForm"),
    upiId: document.getElementById("upiId"),
    payeeName: document.getElementById("payeeName"),
    amount: document.getElementById("amount"),
    note: document.getElementById("note"),

    generateButton: document.getElementById("generateButton"),
    downloadButton: document.getElementById("downloadButton"),
    whatsappButton: document.getElementById("whatsappButton"),
    copyImageButton: document.getElementById("copyImageButton"),
    copyLinkButton: document.getElementById("copyLinkButton"),

    message: document.getElementById("message"),
    result: document.getElementById("result"),
    qrImage: document.getElementById("qrImage"),
    paymentInfo: document.getElementById("paymentInfo"),
    shareLinkText: document.getElementById("shareLinkText")
};

/* =========================================
   INITIALIZATION
========================================= */

document.addEventListener("DOMContentLoaded", initializeApp);

function initializeApp() {
    if (typeof QRCode === "undefined") {
        showMessage(
            "QR library load nahi hui. qrcode.min.js file check karo.",
            "error"
        );
        return;
    }

    if (!elements.form || !elements.qrImage) {
        console.error("Required HTML elements missing.");
        return;
    }

    elements.form.addEventListener("submit", function (event) {
        event.preventDefault();
        generateQR();
    });

    if (elements.downloadButton) {
        elements.downloadButton.addEventListener("click", downloadQR);
    }

    if (elements.whatsappButton) {
        elements.whatsappButton.addEventListener("click", shareWhatsApp);
    }

    if (elements.copyImageButton) {
        elements.copyImageButton.addEventListener("click", copyQRImage);
    }

    if (elements.copyLinkButton) {
        elements.copyLinkButton.addEventListener("click", copyShareLink);
    }

    if (elements.result) {
        elements.result.hidden = true;
    }

    loadSharedQR();
}

/* =========================================
   MESSAGE SYSTEM
========================================= */

function showMessage(message, type = "info") {
    if (!elements.message) {
        console.log(message);
        return;
    }

    elements.message.textContent = message;
    elements.message.className = "message " + type;
    elements.message.hidden = false;
}

function hideMessage() {
    if (!elements.message) return;

    elements.message.textContent = "";
    elements.message.hidden = true;
}

/* =========================================
   VALIDATION
========================================= */

function validateInputs() {
    const upiId = elements.upiId.value.trim();
    const payeeName = elements.payeeName.value.trim();
    const amountValue = elements.amount.value.trim();
    const note = elements.note.value.trim();

    if (!upiId) {
        showMessage("Please UPI ID enter karo.", "error");
        elements.upiId.focus();
        return null;
    }

    if (!/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(upiId)) {
        showMessage("Please valid UPI ID enter karo.", "error");
        elements.upiId.focus();
        return null;
    }

    if (!payeeName) {
        showMessage("Please payee name enter karo.", "error");
        elements.payeeName.focus();
        return null;
    }

    if (!amountValue) {
        showMessage("Please amount enter karo.", "error");
        elements.amount.focus();
        return null;
    }

    const amount = Number(amountValue);

    if (!Number.isFinite(amount) || amount <= 0) {
        showMessage("Amount zero se greater hona chahiye.", "error");
        elements.amount.focus();
        return null;
    }

    if (amount > 10000000) {
        showMessage("Amount bahut zyada hai. Please check karo.", "error");
        elements.amount.focus();
        return null;
    }

    return {
        upiId,
        payeeName,
        amount: amount.toFixed(2),
        note
    };
}

/* =========================================
   GENERATE UNIQUE RECORD ID
========================================= */

function generateRecordId() {
    const randomPart = Math.random()
        .toString(36)
        .substring(2, 8)
        .toUpperCase();

    return "QR-" + Date.now() + "-" + randomPart;
}

/* =========================================
   CREATE UPI PAYMENT LINK
========================================= */

function createUPILink(data) {
    const params = new URLSearchParams();

    params.set("pa", data.upiId);
    params.set("pn", data.payeeName);
    params.set("am", data.amount);
    params.set("cu", "INR");

    if (data.note) {
        params.set("tn", data.note);
    }

    return "upi://pay?" + params.toString();
}

/* =========================================
   CREATE SHARE LINK
========================================= */

function createShareLink(upiLink, recordId) {
    const shareURL = new URL(SITE_URL);

    shareURL.searchParams.set("upi", upiLink);
    shareURL.searchParams.set("rid", recordId);

    return shareURL.toString();
}

/* =========================================
   GENERATE QR CODE
========================================= */

async function generateQR(sharedData = null, sharedRecordId = null) {
    hideMessage();

    const button = elements.generateButton;

    if (button) {
        button.disabled = true;
        button.textContent = "Generating...";
    }

    try {
        let data;

        if (sharedData) {
            data = sharedData;
        } else {
            data = validateInputs();

            if (!data) {
                return;
            }
        }

        const recordId = sharedRecordId || generateRecordId();

        const upiLink = createUPILink(data);
        const shareLink = createShareLink(upiLink, recordId);

        const canvas = document.createElement("canvas");

        await QRCode.toCanvas(canvas, upiLink, {
            width: 320,
            margin: 3,
            errorCorrectionLevel: "H",
            color: {
                dark: "#000000",
                light: "#FFFFFF"
            }
        });

        currentCanvas = canvas;
        currentQRDataURL = canvas.toDataURL("image/png");
        currentUPILink = upiLink;
        currentShareLink = shareLink;
        currentRecordId = recordId;

        displayQR(data, recordId);

        if (!sharedData) {
            saveToGoogleSheet(data, recordId, upiLink, shareLink);
        }

        showMessage(
            sharedData
                ? "Shared QR code successfully loaded."
                : "QR code generated. Sheet submission sent.",
            "success"
        );

    } catch (error) {
        console.error("QR generation error:", error);

        showMessage(
            "QR generate nahi hua. QR library aur internet connection check karo.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Generate QR Code";
        }
    }
}

/* =========================================
   DISPLAY QR RESULT
========================================= */

function displayQR(data, recordId) {
    elements.qrImage.src = currentQRDataURL;
    elements.qrImage.alt = "UPI Payment QR Code";

    if (elements.paymentInfo) {
        elements.paymentInfo.textContent =
            "Payee: " + data.payeeName +
            " | UPI ID: " + data.upiId +
            " | Amount: ₹" + data.amount +
            " | Record ID: " + recordId;
    }

    if (elements.shareLinkText) {
        elements.shareLinkText.textContent = currentShareLink;
    }

    if (elements.result) {
        elements.result.hidden = false;
    }

    if (elements.form) {
        elements.form.hidden = true;
    }
}

/* =========================================
   SAVE DATA TO GOOGLE SHEET
========================================= */

async function saveToGoogleSheet(data, recordId, upiLink, shareLink) {
    const payload = {
        action: "save",

        recordId: recordId,
        generatedAt: new Date().toISOString(),

        upiId: data.upiId,
        payeeName: data.payeeName,
        amount: data.amount,
        currency: "INR",
        description: data.note,

        upiPaymentLink: upiLink,
        paymentStatus: "PENDING",

        utr: "",
        verificationDate: "",
        adminNotes: "",

        sharingLink: shareLink
    };

    try {
        await fetch(GOOGLE_SCRIPT_URL, {
            method: "POST",
            mode: "no-cors",
            headers: {
                "Content-Type": "text/plain;charset=utf-8"
            },
            body: JSON.stringify(payload)
        });

        console.log("Google Sheet submission sent:", payload);

    } catch (error) {
        console.error("Google Sheet submission error:", error);

        showMessage(
            "QR generate ho gaya, lekin Google Sheet request send nahi ho payi.",
            "error"
        );
    }
}

/* =========================================
   DOWNLOAD QR CODE
========================================= */

function downloadQR() {
    if (!currentQRDataURL) {
        showMessage("Pehle QR generate karo.", "error");
        return;
    }

    const link = document.createElement("a");

    link.href = currentQRDataURL;
    link.download = "UPI-QR-" + currentRecordId + ".png";

    document.body.appendChild(link);
    link.click();
    link.remove();
}

/* =========================================
   COPY QR IMAGE
========================================= */

async function copyQRImage() {
    if (!currentCanvas) {
        showMessage("Pehle QR generate karo.", "error");
        return;
    }

    try {
        if (!navigator.clipboard || !window.ClipboardItem) {
            throw new Error("Image clipboard not supported.");
        }

        const blob = await new Promise((resolve, reject) => {
            currentCanvas.toBlob((result) => {
                if (result) {
                    resolve(result);
                } else {
                    reject(new Error("Image conversion failed."));
                }
            }, "image/png");
        });

        await navigator.clipboard.write([
            new ClipboardItem({
                "image/png": blob
            })
        ]);

        showMessage("QR image copied successfully.", "success");

    } catch (error) {
        console.error("Copy image error:", error);

        showMessage(
            "Image copy supported nahi hai. QR download karke share karo.",
            "error"
        );
    }
}

/* =========================================
   COPY SHARE LINK
========================================= */

async function copyShareLink() {
    if (!currentShareLink) {
        showMessage("Pehle QR generate karo.", "error");
        return;
    }

    try {
        await navigator.clipboard.writeText(currentShareLink);

        showMessage("Share link copied successfully.", "success");

    } catch (error) {
        const textArea = document.createElement("textarea");

        textArea.value = currentShareLink;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";

        document.body.appendChild(textArea);

        textArea.select();

        const copied = document.execCommand("copy");

        textArea.remove();

        if (copied) {
            showMessage("Share link copied successfully.", "success");
        } else {
            showMessage("Link copy nahi ho paya.", "error");
        }
    }
}

/* =========================================
   WHATSAPP SHARE
========================================= */

function shareWhatsApp() {
    if (!currentShareLink) {
        showMessage("Pehle QR generate karo.", "error");
        return;
    }

    const message =
        "UPI Payment QR Details\n\n" +
        "Payment Link: " + currentUPILink + "\n\n" +
        "Open QR: " + currentShareLink;

    const whatsappURL =
        "https://wa.me/?text=" + encodeURIComponent(message);

    window.open(whatsappURL, "_blank", "noopener,noreferrer");
}

/* =========================================
   LOAD SHARED QR FROM URL
========================================= */

function loadSharedQR() {
    try {
        const params = new URLSearchParams(window.location.search);

        const sharedUPI = params.get("upi");
        const sharedRecordId = params.get("rid");

        if (!sharedUPI) {
            return;
        }

        const upiURL = new URL(sharedUPI);

        if (
            upiURL.protocol !== "upi:" ||
            upiURL.hostname !== "pay"
        ) {
            showMessage("Invalid UPI payment link.", "error");
            return;
        }

        const upiParams = upiURL.searchParams;

        const upiId = upiParams.get("pa");
        const payeeName = upiParams.get("pn");
        const amount = upiParams.get("am");
        const note = upiParams.get("tn") || "";

        if (!upiId || !payeeName || !amount) {
            showMessage("Shared payment details incomplete hain.", "error");
            return;
        }

        const amountNumber = Number(amount);

        if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
            showMessage("Shared payment amount invalid hai.", "error");
            return;
        }

        const sharedData = {
            upiId: upiId,
            payeeName: payeeName,
            amount: amountNumber.toFixed(2),
            note: note
        };

        if (elements.upiId) {
            elements.upiId.value = sharedData.upiId;
        }

        if (elements.payeeName) {
            elements.payeeName.value = sharedData.payeeName;
        }

        if (elements.amount) {
            elements.amount.value = sharedData.amount;
        }

        if (elements.note) {
            elements.note.value = sharedData.note;
        }

        generateQR(sharedData, sharedRecordId || generateRecordId());

    } catch (error) {
        console.error("Shared QR loading error:", error);

        showMessage(
            "Share link invalid hai ya payment details read nahi ho paayi.",
            "error"
        );
    }
}
