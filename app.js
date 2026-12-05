“use strict”;

// GOOGLE APPS SCRIPT URL
const GOOGLE_SCRIPT_URL =
“https://script.google.com/macros/s/AKfycbzM3WoVdEIhp2vL6rJxBPdJRG00BjgRag6R8RouNeFlXdwv-OD0ikZ34UvNAh2g8jI-Vg/exec”;

let currentUPILink = “”;
let currentRecordId = “”;
let currentShareURL = “”;
let qrBlob = null;

const $ = id => document.getElementById(id);

function showMessage(text,color=”#2563eb”){
const box=$(“message”);
box.style.display=“block”;
box.style.background=color+“15”;
box.style.color=color;
box.textContent=text;
}

function escapeHTML(value){
return String(value).replace(/[&<>”’]/g,c=>({
“&”:”&”,
“<”:”<”,
“>”:”>”,
‘”’:”"”,
“’”:”'”
})[c]);
}

function createRecordID(){
return “QR-”+Date.now().toString(36).toUpperCase()+”-”+
Math.random().toString(36).slice(2,8).toUpperCase();
}

function createShareURL(){
const base=location.origin+location.pathname;
const p=new URLSearchParams();
p.set(“upi”,currentUPILink);
p.set(“rid”,currentRecordId);
return base+”?”+p.toString();
}

async function saveToGoogleSheets(data){
if(!GOOGLE_SCRIPT_URL){
showMessage(“Google Sheets URL missing.”,”#dc2626”);
return;
}

try{
    await fetch(GOOGLE_SCRIPT_URL,{
        method:"POST",
        mode:"no-cors",
        headers:{
            "Content-Type":"text/plain;charset=utf-8"
        },
        body:JSON.stringify(data)
    });
    showMessage(
        "Submission sent to Google Sheets. Check your sheet to confirm.",
        "#16a34a"
    );
}catch(error){
    console.error(error);
    showMessage("Google Sheets submission failed.","#dc2626");
}

}

async function generateQR(sharedData=null,sharedRecordId=null){

const button=$("generateButton");
button.disabled=true;
try{
    // CHECK LOCAL QR LIBRARY
    if(!window.QRCode || typeof QRCode.toCanvas!=="function"){
        throw new Error(
            "qrcode.min.js missing or incompatible. Upload the correct browser build."
        );
    }
    const upiId=sharedData?
        sharedData.pa:$("upiId").value.trim();
    const payee=sharedData?
        sharedData.pn:$("payeeName").value.trim();
    const amountText=sharedData?
        sharedData.am:$("amount").value.trim();
    const note=sharedData?
        (sharedData.tn||""):$("note").value.trim();
    if(!upiId||!payee||!amountText){
        showMessage("Fill all required fields.","#dc2626");
        return;
    }
    if(!/^[^@\s]+@[^@\s]+$/.test(upiId)){
        showMessage("Invalid UPI ID.","#dc2626");
        return;
    }
    const amount=Number(amountText);
    if(!Number.isFinite(amount)||amount<=0){
        showMessage("Enter a valid amount.","#dc2626");
        return;
    }
    const p=new URLSearchParams();
    p.set("pa",upiId);
    p.set("pn",payee);
    p.set("am",amount.toFixed(2));
    p.set("cu","INR");
    if(note)p.set("tn",note);
    currentUPILink="upi://pay?"+p.toString();
    currentRecordId=sharedRecordId||createRecordID();
    currentShareURL=createShareURL();
    const canvas=document.createElement("canvas");
    await QRCode.toCanvas(canvas,currentUPILink,{
        width:400,
        margin:4,
        errorCorrectionLevel:"M"
    });
    qrBlob=await new Promise((resolve,reject)=>{
        canvas.toBlob(blob=>{
            if(blob)resolve(blob);
            else reject(new Error("PNG creation failed"));
        },"image/png");
    });
    $("qrImage").src=URL.createObjectURL(qrBlob);
    $("paymentInfo").innerHTML=
        "<strong>Record ID:</strong> "+escapeHTML(currentRecordId)+
        "<br><strong>Payee:</strong> "+escapeHTML(payee)+
        "<br><strong>UPI ID:</strong> "+escapeHTML(upiId)+
        "<br><strong>Amount:</strong> ₹"+amount.toFixed(2)+
        "<br><strong>Description:</strong> "+escapeHTML(note||"None")+
        "<br><strong>Status:</strong> PENDING";
    $("shareLinkText").textContent=currentShareURL;
    $("result").style.display="block";
    $("inputForm").classList.add("hidden");
    if(!sharedData){
        await saveToGoogleSheets({
            recordId:currentRecordId,
            createdAt:new Date().toISOString(),
            upiId,
            payeeName:payee,
            amount:amount.toFixed(2),
            currency:"INR",
            description:note,
            upiUri:currentUPILink,
            shareUrl:currentShareURL,
            paymentStatus:"PENDING"
        });
    }else{
        showMessage("Shared QR loaded successfully.","#16a34a");
    }
}catch(error){
    console.error(error);
    showMessage(error.message,"#dc2626");
}finally{
    button.disabled=false;
}

}

function downloadQR(){
if(!qrBlob)return;
const url=URL.createObjectURL(qrBlob);
const a=document.createElement(“a”);
a.href=url;
a.download=currentRecordId+”.png”;
a.click();
setTimeout(()=>URL.revokeObjectURL(url),2000);
}

async function copyQRImage(){
if(!qrBlob)return;
try{
await navigator.clipboard.write([
new ClipboardItem({“image/png”:qrBlob})
]);
showMessage(“QR image copied!”,”#16a34a”);
}catch(error){
showMessage(“Image copy unavailable. Download instead.”,”#d97706”);
}
}

async function copyShareLink(){
if(!currentShareURL)return;
try{
await navigator.clipboard.writeText(currentShareURL);
showMessage(“Sharing link copied!”,”#16a34a”);
}catch(error){
prompt(“Copy sharing link:”,currentShareURL);
}
}

async function shareWhatsApp(){
if(!qrBlob)return;

const file=new File([qrBlob],currentRecordId+".png",{
    type:"image/png"
});
try{
    if(navigator.share&&navigator.canShare&&
       navigator.canShare({files:[file]})){
        await navigator.share({
            files:[file],
            title:"UPI Payment QR",
            text:"Payment QR "+currentRecordId+"\n"+currentShareURL
        });
    }else{
        downloadQR();
        window.open(
            "https://wa.me/?text="+
            encodeURIComponent("Payment QR: "+currentShareURL),
            "_blank"
        );
    }
}catch(error){
    if(error.name!=="AbortError"){
        showMessage("Sharing failed. Download QR instead.","#dc2626");
    }
}

}

async function loadSharedQR(){
const params=new URLSearchParams(location.search);
const sharedUPI=params.get(“upi”);
const rid=params.get(“rid”);

if(!sharedUPI)return;
try{
    const url=new URL(sharedUPI);
    if(url.protocol!=="upi:"||url.hostname!=="pay"){
        throw new Error("Invalid UPI link");
    }
    const p=url.searchParams;
    const data={
        pa:p.get("pa"),
        pn:p.get("pn"),
        am:p.get("am"),
        tn:p.get("tn")||""
    };
    if(!data.pa||!data.pn||!data.am){
        throw new Error("Incomplete payment details");
    }
    $("inputForm").classList.add("hidden");
    await generateQR(data,rid);
}catch(error){
    showMessage(error.message,"#dc2626");
}

}

document.addEventListener(“DOMContentLoaded”,()=>{

$("generateButton").addEventListener("click",()=>generateQR());
$("downloadButton").addEventListener("click",downloadQR);
$("whatsappButton").addEventListener("click",shareWhatsApp);
$("copyImageButton").addEventListener("click",copyQRImage);
$("copyLinkButton").addEventListener("click",copyShareLink);
loadSharedQR();

});
