import React, { useState } from "react";
import PropTypes from "prop-types";
import axios from "axios";
import Modal from "./Modal";
import { useToast } from "./ToastProvider";
import { PINATA_API_KEY, PINATA_SECRET_API_KEY, PINATA_API_BASE } from "../config";

const FileUpload = ({ contract, account, provider, onUploadSuccess }) => {
  const toast = useToast();
  const [files, setFiles] = useState([]); // For multiple files
  const [fileName, setFileName] = useState("No files selected");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [isMultipleMode, setIsMultipleMode] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  const truncateName = (name) => {
    if (!name) return "File";
    return name.length > 28 ? `${name.slice(0, 22)}...` : name;
  };

  const getIconForMime = (mime = "") => {
    if (mime.startsWith("image/")) return "fa-file-image";
    if (mime.startsWith("video/")) return "fa-file-video";
    if (mime.startsWith("audio/")) return "fa-file-audio";
    if (mime.includes("pdf")) return "fa-file-pdf";
    if (mime.includes("zip") || mime.includes("rar")) return "fa-file-zipper";
    if (mime.includes("word") || mime.includes("document")) return "fa-file-word";
    return "fa-file";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Check if wallet is connected
    if (!account || account.length === 0) {
      toast.showError("Please connect your wallet first");
      return;
    }

    const isDisconnected = localStorage.getItem("walletDisconnected");
    if (isDisconnected === "true") {
      toast.showError("Your wallet is disconnected. Please reconnect.");
      return;
    }
    
     if (files.length > 0) {
       if (!PINATA_API_KEY || !PINATA_SECRET_API_KEY) {
         toast.showError("Missing Pinata credentials. Set REACT_APP_PINATA_* in .env.");
         return;
       }
       // Multiple files upload
       try {
         setIsUploading(true);
         const uploadedHashes = [];

        
        for (let i = 0; i < files.length; i++) {
          const formData = new FormData();
          formData.append("file", files[i]);
          
          setUploadStatus(`Uploading file ${i + 1}/${files.length}: ${truncateName(files[i].name)}...`);
          setUploadProgress(Math.round(((i + 0.5) / files.length) * 100));
          
          const resFile = await axios({
            method: "post",
            url: `${PINATA_API_BASE}/pinning/pinFileToIPFS`,
            data: formData,
            headers: {
              pinata_api_key: PINATA_API_KEY,
              pinata_secret_api_key: PINATA_SECRET_API_KEY,
              "Content-Type": "multipart/form-data",
            },
          });
          
          uploadedHashes.push(`ipfs://${resFile.data.IpfsHash}`);
          setUploadProgress(Math.round(((i + 1) / files.length) * 100));
        }
        
        setUploadStatus("Confirming on blockchain...");
        setUploadProgress(100);
        
        const signer = contract.connect(provider.getSigner());
        const tx = await signer.addMultiple(account, uploadedHashes);
        await tx.wait();
        
        setFiles([]);
        setFileName("No files selected");
        setUploadProgress(0);
        setUploadStatus("");
        
        const label = document.getElementById("fileLabel");
        label.innerHTML = '<i class="fa-solid fa-cloud-arrow-up fa-bounce"></i>';
        document.getElementById("upload-para").style.display = "block";
        
        toast.showSuccess(`Successfully uploaded ${uploadedHashes.length} file${uploadedHashes.length > 1 ? 's' : ''}`);
        
        if (onUploadSuccess) {
          onUploadSuccess();
        }
      } catch (e) {
        if (e.code === 4001 || e.code === 'ACTION_REJECTED') {
          toast.showInfo("Upload cancelled");
        } else if (e.message.includes("not")) {
          toast.showError("Wallet not connected. Please reconnect.");
        } else {
          toast.showError("Unable to upload files: " + (e.message || "Unknown error"));
        }
        console.error(e);
      } finally {
        setIsUploading(false);
        setUploadProgress(0);
        setUploadStatus("");
      }
    }
  };

  const retrieveFile = (e) => {
    const input = e.target;
    const label = document.getElementById("fileLabel");
    
    if (input && input.files && input.files.length > 0) {
      const fileArray = Array.from(input.files);
      setFiles(fileArray);
      setFileName(`${fileArray.length} file${fileArray.length > 1 ? 's' : ''} selected`);
      label.textContent = "";
    } else {
      label.innerHTML = '<i class="fa-solid fa-cloud-arrow-up fa-bounce"></i>';
      document.getElementById("upload-para").style.display = "block";
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.target.className === 'form' || e.target.className.includes('form')) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    
    const droppedFiles = e.dataTransfer.files;
    if (droppedFiles && droppedFiles.length > 0) {
      const fileArray = Array.from(droppedFiles);
      setFiles(fileArray);
      setFileName(`${fileArray.length} file${fileArray.length > 1 ? 's' : ''} selected`);
      document.getElementById("fileLabel").textContent = "";
      document.getElementById("upload-para").style.display = "none";
    }
  };

  const [currentButton, setCurrentButton] = useState("upload");



  return (
    <>
      <div className="upload-share-container">
        <div className="toggleWrapper">
          <input type="checkbox" className="dn" id="dn" />
          <label
            htmlFor="dn"
            className="toggle"
            onClick={() =>
              setCurrentButton(currentButton === "share" ? "upload" : "share")
            }
          >
            <span className="toggle__handler"></span>
          </label>
        </div>
        {currentButton === "upload" && (
          <div className="wrapper">
            <h3>Upload Your Files</h3>
            <p className="first-desc">
              File supported type : PNG , MP3 ,MP4, WEBP{" "}
            </p>
            <div
              className={`form ${isDragging ? 'dragging' : ''}`}
              onClick={() => document.getElementById("my-file").click()}
              onSubmit={handleSubmit}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <label
                htmlFor="my-file"
                id="fileLabel"
                className="custom-file-upload"
              >
                <i className="fa-solid fa-cloud-arrow-up fa-bounce"></i>
              </label>
              <input
                type="file"
                id="my-file"
                name="myfile"
                disabled={!account}
                multiple
                onChange={(e) => {
                  retrieveFile(e);
                  document.getElementById("upload-para").style.display = "none";
                }}
              />
              {files.length > 0 && (
                <div className="multiple-files-preview">
                  <p><i className="fa-solid fa-files"></i> {files.length} file(s) ready to upload</p>
                </div>
              )}

              <p id="upload-para" className="upload-para">
                Browse or Drag here to upload
              </p>
              {!isUploading && !isUploading && files.length > 0 && (
                <div className="selected-files-preview">
                  <div className="preview-list">
                    {files.slice(0, 4).map((f) => (
                      <div className="preview-chip" key={`${f.name}-${f.size}`} title={f.name}>
                        <span className="chip-icon"><i className={`fa-solid ${getIconForMime(f.type)}`}></i></span>
                        <span className="chip-text">{truncateName(f.name)}</span>
                      </div>
                    ))}
                    {files.length > 4 && (
                      <div className="preview-chip more">+{files.length - 4} more</div>
                    )}
                  </div>
                </div>
              )}
              {isUploading && (
                <div className="upload-progress-container">
                  <div className="upload-spinner">
                    <i className="fa-solid fa-spinner fa-spin"></i>
                  </div>
                  {uploadStatus && <div className="upload-status-message">{uploadStatus}</div>}
                </div>
              )}
            </div>
            {!isUploading && (
              <button
                type="submit"
                className="upload"
                disabled={files.length === 0 || !account || account.length === 0}
                onClick={handleSubmit}
                title={!account || account.length === 0 ? "Connect wallet to upload" : ""}
              >
                {files.length > 0 ? `Upload ${files.length} File${files.length > 1 ? 's' : ''}` : 'Upload'}
              </button>
            )}
          </div>
        )}
        {currentButton === "share" && (
          <div className="share-wrapper">
            <h3>Share Your Files</h3>
            <Modal contract={contract} />
          </div>
        )}
      </div>
    </>
  );
};

FileUpload.propTypes = {
  contract: PropTypes.shape({
    connect: PropTypes.func,
  }),
  account: PropTypes.string,
  provider: PropTypes.shape({
    getSigner: PropTypes.func,
  }),
  onUploadSuccess: PropTypes.func,
};
export default FileUpload;
