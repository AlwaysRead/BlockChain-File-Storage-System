import React, { useState, useImperativeHandle, forwardRef, useEffect, useCallback } from "react";
import PropTypes from "prop-types";
import { useToast } from "./ToastProvider";
import { PINATA_API_KEY, PINATA_SECRET_API_KEY, PINATA_API_BASE, PINATA_GATEWAY_BASE } from "../config";
import "./Secondfile.css";

const Display = forwardRef(({ contract, account }, ref) => {
  const toast = useToast();
  const [data, setData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [showData, setShowData] = useState(false);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState("grid"); // 'grid' or 'list'
  const [fileTypes, setFileTypes] = useState({});
  const [currentAddress, setCurrentAddress] = useState(""); // Store the current searched address
  const [selectedFiles, setSelectedFiles] = useState(new Set()); // Track selected files
  const [isSelectionMode, setIsSelectionMode] = useState(false); // Toggle selection mode
  const [confirmDialog, setConfirmDialog] = useState({ open: false, message: '', onConfirm: null });
  const [isDeleting, setIsDeleting] = useState(false);
  const [filterType, setFilterType] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [previewModal, setPreviewModal] = useState({ open: false, file: null, index: 0 });
  const [userPermission, setUserPermission] = useState(2); // 0 = NONE, 1 = READ_ONLY, 2 = READ_DELETE

  const openConfirm = (message, onConfirm) => {
    setConfirmDialog({ open: true, message, onConfirm });
  };

  const closeConfirm = () => {
    setConfirmDialog({ open: false, message: '', onConfirm: null });
  };

  const detectFileType = async (url, cid) => {
    // Check if we already detected this file
    if (fileTypes[cid]) return fileTypes[cid];

    try {
      const response = await fetch(url, { method: 'HEAD' });
      const contentType = response.headers.get('Content-Type');
      
      let type = 'file';
      if (contentType) {
        if (contentType.startsWith('image/')) type = 'image';
        else if (contentType.startsWith('video/')) type = 'video';
        else if (contentType.includes('pdf')) type = 'pdf';
        else if (contentType.includes('word') || contentType.includes('document')) type = 'document';
        else if (contentType.includes('zip') || contentType.includes('rar') || contentType.includes('compressed')) type = 'archive';
      }
      
      setFileTypes(prev => ({ ...prev, [cid]: type }));
      return type;
    } catch (error) {
      return 'file';
    }
  };

  const getFileIcon = (type) => {
    const icons = {
      image: 'fa-file-image',
      video: 'fa-file-video',
      pdf: 'fa-file-pdf',
      document: 'fa-file-word',
      archive: 'fa-file-zipper',
      file: 'fa-file'
    };
    return icons[type] || 'fa-file';
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return 'Unknown';
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${sizes[i]}`;
  };

  const formatDate = (isoString) => {
    if (!isoString) return 'Unknown';
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    return date.toLocaleDateString();
  };

  // Expose triggerRefresh function to parent component
  useImperativeHandle(ref, () => ({
    triggerRefresh: () => {
      if (currentAddress || account) {
        refreshFileList();
      }
    }
  }));

  const toggleFileSelection = (index) => {
    setSelectedFiles(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  const selectAllFiles = (dataArray) => {
    const allIndices = new Set(Array.from({ length: dataArray.length }, (_, i) => i));
    setSelectedFiles(allIndices);
  };

  const clearSelection = () => {
    setSelectedFiles(new Set());
    setIsSelectionMode(false);
  };

  const deleteSelectedFiles = async () => {
    if (selectedFiles.size === 0) {
      toast.showWarning("No files selected");
      return;
    }

    openConfirm(`Delete ${selectedFiles.size} file(s)?`, async () => {
      try {
        setIsDeleting(true);
        // Map selected indices from filteredData to original indices
        const actualIndices = Array.from(selectedFiles)
          .map((i) => (filteredData[i] ? filteredData[i].index : null))
          .filter((i) => i !== null)
          .sort((a, b) => b - a); // Sort descending for safe deletion

        // Unpin all selected files from Pinata using their CIDs
        for (const filteredIndex of Array.from(selectedFiles)) {
          const file = filteredData[filteredIndex];
          if (file && file.cid) {
            const cid = file.cid;
            try {
              if (PINATA_API_KEY && PINATA_SECRET_API_KEY) {
                await fetch(`${PINATA_API_BASE}/pinning/unpin/${cid}`, {
                  method: 'DELETE',
                  headers: {
                    pinata_api_key: PINATA_API_KEY,
                    pinata_secret_api_key: PINATA_SECRET_API_KEY,
                  },
                });
              } else {
                toast.showWarning("Pinata keys not set; skipped unpin.");
              }
              console.log(`File ${cid} unpinned from Pinata`);
            } catch (pinataError) {
              console.error("Error unpinning from Pinata:", pinataError);
              // Continue with blockchain deletion even if Pinata unpin fails
            }
          }
        }

        // Choose correct delete method depending on whether deleting own or shared files
        let tx;
        const isDeletingShared = currentAddress && currentAddress.toLowerCase() !== account.toLowerCase();
        if (isDeletingShared) {
          tx = await contract.deleteMultipleShared(currentAddress, actualIndices);
        } else {
          tx = await contract.deleteMultiple(actualIndices);
        }
        await tx.wait();
        
        clearSelection();
        await refreshFileList();
      } catch (e) {
        console.error("Batch delete error:", e);
        if (e.code === 'ACTION_REJECTED' || e.code === 4001) {
          toast.showInfo("Deletion cancelled");
        } else {
          toast.showError("Error deleting files: " + (e.message || "Unknown error"));
        }
      } finally {
        setIsDeleting(false);
      }
    });
  };

  // Filter and sort functionality
  useEffect(() => {
    let result = [...data];

    // Filter by type
    if (filterType !== "all") {
      result = result.filter(file => file.fileType === filterType);
    }

    // Sort
    switch (sortBy) {
      case "newest":
        result.reverse();
        break;
      case "oldest":
        // Already in order
        break;
      case "name":
        result.sort((a, b) => a.cid.localeCompare(b.cid));
        break;
      default:
        break;
    }

    setFilteredData(result);
  }, [data, filterType, sortBy]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Escape: Close modals or exit selection mode
      if (e.key === "Escape") {
        if (previewModal.open) {
          setPreviewModal({ open: false, file: null, index: 0 });
        } else if (isSelectionMode) {
          clearSelection();
        }
      }

      // Ctrl/Cmd + A: Select all files
      if ((e.ctrlKey || e.metaKey) && e.key === "a" && showData) {
        e.preventDefault();
        if (!isSelectionMode) {
          setIsSelectionMode(true);
        }
        selectAllFiles(filteredData);
      }

      // Delete: Delete selected files
      if (e.key === "Delete" && isSelectionMode && selectedFiles.size > 0) {
        deleteSelectedFiles();
      }

      // Arrow keys in preview modal
      if (previewModal.open) {
        if (e.key === "ArrowLeft") {
          navigatePreview("prev");
        } else if (e.key === "ArrowRight") {
          navigatePreview("next");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSelectionMode, selectedFiles, filteredData, showData, previewModal]);

  const navigatePreview = useCallback((direction) => {
    setPreviewModal(prev => {
      const currentIndex = prev.index;
      let newIndex;
      
      if (direction === "next") {
        newIndex = (currentIndex + 1) % filteredData.length;
      } else {
        newIndex = (currentIndex - 1 + filteredData.length) % filteredData.length;
      }
      
      return {
        open: true,
        file: filteredData[newIndex],
        index: newIndex
      };
    });
  }, [filteredData]);

  const openPreview = (file, index) => {
    setPreviewModal({ open: true, file, index });
  };

  const getdata = async () => {
    let dataArray;
    const addressInput = document.querySelector(".address");
    const Otheraddress = addressInput ? addressInput.value : "";

    setLoading(true);

    try {
      if (Otheraddress) {
        dataArray = await contract.display(Otheraddress);
        setCurrentAddress(Otheraddress);
        // Check if viewing own files or someone else's
        if (Otheraddress.toLowerCase() === account.toLowerCase()) {
          setUserPermission(2); // Full access to own files
        } else {
          // Check permission for other address
          const permission = await contract.getPermission(Otheraddress, account);
          setUserPermission(permission);
        }
      } else {
        dataArray = await contract.display(account);
        setCurrentAddress(account);
        setUserPermission(2); // Full access to own files
      }
    } catch (e) {
      setLoading(false);
      toast.showError("You don't have access");
      return;
    }

    if (!dataArray || dataArray.length === 0) {
      setLoading(false);
      toast.showInfo("No files to display");
      setData([]);
      setShowData(false);
      return;
    }

    const processedData = await Promise.all(dataArray.map(async (item, i) => {
      const cid = item.replace("ipfs://", "");
         const url = `${PINATA_GATEWAY_BASE}/ipfs/${cid}`;

      const fileType = await detectFileType(url, cid);
      const displayName = cid;
      const fileName = cid.length > 22 ? `${cid.substring(0, 18)}...` : cid;
      
      // Fetch file metadata
      let fileSize = null;
      let timestamp = new Date().toISOString();
      try {
        const response = await fetch(url, { method: 'HEAD' });
        if (response.ok) {
          const contentLength = response.headers.get('Content-Length');
          if (contentLength) {
            fileSize = parseInt(contentLength);
          }
          const lastModified = response.headers.get('Last-Modified');
          if (lastModified) {
            timestamp = new Date(lastModified).toISOString();
          }
        }
      } catch (err) {
        console.error('Failed to fetch metadata:', err);
      }
      
      return { cid, url, fileType, fileName, displayName, index: i, fileSize, timestamp };
    }));

    setData(processedData);
    setShowData(true);
    setSelectedFiles(new Set());
    setIsSelectionMode(false);
    setLoading(false);
  };

  const deleteFile = async (index) => {
    openConfirm("Delete this file?", async () => {
      try {
        setIsDeleting(true);
        // Map filtered index to original index
        const file = filteredData[index];
        const actualIndex = file ? file.index : index;

        // Unpin from Pinata using CID from filtered data
        if (file && file.cid) {
          try {
            if (PINATA_API_KEY && PINATA_SECRET_API_KEY) {
              await fetch(`${PINATA_API_BASE}/pinning/unpin/${file.cid}`, {
                method: 'DELETE',
                headers: {
                  pinata_api_key: PINATA_API_KEY,
                  pinata_secret_api_key: PINATA_SECRET_API_KEY,
                },
              });
            } else {
              toast.showWarning("Pinata keys not set; skipped unpin.");
            }
            console.log(`File ${file.cid} unpinned from Pinata`);
          } catch (pinataError) {
            console.error("Error unpinning from Pinata:", pinataError);
            // Continue with blockchain deletion even if Pinata unpin fails
          }
        }

        // Choose correct delete method depending on whether deleting own or shared file
        let tx;
        const isDeletingShared = currentAddress && currentAddress.toLowerCase() !== account.toLowerCase();
        if (isDeletingShared) {
          tx = await contract.deleteUrlShared(currentAddress, actualIndex);
        } else {
          tx = await contract.deleteUrl(actualIndex);
        }
        // Wait for transaction to be mined
        await tx.wait();
        
        // Automatically refresh the file list
        await refreshFileList();
      } catch (e) {
        console.error("Delete error:", e);
        if (e.code === 'ACTION_REJECTED' || e.code === 4001) {
          toast.showInfo("Deletion cancelled");
        } else {
          toast.showError("Error deleting file: " + (e.message || "Unknown error"));
        }
      } finally {
        setIsDeleting(false);
      }
    });
  };

  const refreshFileList = async () => {
    try {
      let dataArray;
      if (currentAddress) {
        dataArray = await contract.display(currentAddress);
      } else {
        dataArray = await contract.display(account);
      }

      if (!dataArray || dataArray.length === 0) {
        setData([]);
        setShowData(false);
          toast.showInfo("No more files to display");
        return;
      }

      const processedData = await Promise.all(dataArray.map(async (item, i) => {
        const cid = item.replace("ipfs://", "");
        const url = `${PINATA_GATEWAY_BASE}/ipfs/${cid}`;
        const fileType = await detectFileType(url, cid);
        const displayName = cid;
        const fileName = cid.length > 22 ? `${cid.substring(0, 18)}...` : cid;
        
        // Fetch file metadata
        let fileSize = null;
        let timestamp = new Date().toISOString();
        try {
          const response = await fetch(url, { method: 'HEAD' });
          if (response.ok) {
            const contentLength = response.headers.get('Content-Length');
            if (contentLength) {
              fileSize = parseInt(contentLength);
            }
            const lastModified = response.headers.get('Last-Modified');
            if (lastModified) {
              timestamp = new Date(lastModified).toISOString();
            }
          }
        } catch (err) {
          console.error('Failed to fetch metadata:', err);
        }
        
        return { cid, url, fileType, fileName, displayName, index: i, fileSize, timestamp };
      }));

      setData(processedData);
      setShowData(true);
      setSelectedFiles(new Set());
    } catch (e) {
      console.error("Refresh error:", e);
    }
  };

  const renderFileCard = (fileData, index) => {
    const { cid, url, fileType, fileName, displayName } = fileData;

    if (viewMode === 'list') {
      return (
        <div 
          key={index} 
          className={`file-list-item ${selectedFiles.has(index) ? 'selected' : ''} ${isSelectionMode ? 'selection-mode' : ''}`}
        >
          {isSelectionMode && (
            <div 
              className="selection-overlay-list"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleFileSelection(index);
              }}
            />
          )}
          <div className="file-info">
            <i className={`fa-solid ${getFileIcon(fileType)} file-icon`}></i>
            <span className="file-badge file-badge-inline">{fileType?.toUpperCase() || 'FILE'}</span>
            <span className="file-name" title={displayName}>{fileName}</span>
          </div>
          <div className="file-list-actions">
            <a href={url} target="_blank" rel="noreferrer" className="action-btn view-btn" title="View">
              <i className="fa-solid fa-eye"></i>
            </a>
            <a href={url} download className="action-btn download-btn" title="Download">
              <i className="fa-solid fa-download"></i>
            </a>
            {!isSelectionMode && userPermission === 2 && (
              <button className="action-btn delete-btn" onClick={() => deleteFile(index)} title="Delete">
                <i className="fa-solid fa-trash"></i>
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div 
        key={index} 
        className={`file-card ${selectedFiles.has(index) ? 'selected' : ''} ${isSelectionMode ? 'selection-mode' : ''}`}
      >
        {isSelectionMode && (
          <div 
            className="selection-overlay"
            onClick={(e) => {
              e.preventDefault();
              toggleFileSelection(index);
            }}
          />
        )}
        {!isSelectionMode && userPermission === 2 && (
          <button className="delete-button" onClick={() => deleteFile(index)}>
            <i className="fa-solid fa-trash"></i>
          </button>
        )}

        <a 
          href={url} 
          target="_blank" 
          rel="noreferrer" 
          className="file-link"
          title={displayName}
        >
          <span className="file-badge">{fileType?.toUpperCase() || 'FILE'}</span>
          {fileType === 'image' ? (
            <img
              src={url}
              alt="File preview"
              className="file-preview"
              loading="lazy"
            />
          ) : fileType === 'video' ? (
            <video
              className="file-preview"
              preload="metadata"
            >
              <source src={url} />
            </video>
          ) : fileType === 'pdf' ? (
            <div className="file-placeholder">
              <i className="fa-solid fa-file-pdf fa-3x" style={{color: '#dc2626'}}></i>
              <div className="file-type-label">PDF</div>
            </div>
          ) : (
            <div className="file-placeholder">
              <i className={`fa-solid ${getFileIcon(fileType)} fa-3x`} style={{color: 'var(--accent)'}}></i>
              <div className="file-type-label">{fileType.toUpperCase()}</div>
            </div>
          )}
        </a>

        <div className="file-card-footer">
          <div className="file-info-column">
            <span className="file-name-truncate" title={displayName}>{fileName}</span>
            <div className="file-metadata">
              {fileData.fileSize && (
                <span className="metadata-item" title="File size">
                  <i className="fa-solid fa-database"></i>
                  {formatFileSize(fileData.fileSize)}
                </span>
              )}
              {fileData.timestamp && (
                <span className="metadata-item" title={new Date(fileData.timestamp).toLocaleString()}>
                  <i className="fa-solid fa-clock"></i>
                  {formatDate(fileData.timestamp)}
                </span>
              )}
            </div>
          </div>
          <div className="file-actions">
            <button 
              className="action-icon" 
              title="Preview"
              onClick={(e) => {
                e.preventDefault();
                if (fileType === 'image' || fileType === 'video' || fileType === 'pdf') {
                  openPreview(fileData, index);
                }
              }}
              disabled={fileType !== 'image' && fileType !== 'video' && fileType !== 'pdf'}
            >
              <i className="fa-solid fa-eye"></i>
            </button>
            <a href={url} download className="action-icon" title="Download">
              <i className="fa-solid fa-download"></i>
            </a>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="display-header">
        <div className="search-bar">
          <input
            type="text"
            className="address"
            placeholder="Enter Account Address"
          />
          <button
            className="search-button"
            onClick={() => {
              getdata();
              setShowData(true);
            }}
            disabled={loading}
          >
            {loading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-magnifying-glass"></i>}
          </button>
        </div>
        
        {showData && data.length > 0 && (
          <>
            <div className="search-filter-bar">
              <select 
                className="filter-select"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
              >
                <option value="all">All Types</option>
                <option value="image">Images</option>
                <option value="video">Videos</option>
                <option value="pdf">PDFs</option>
                <option value="document">Documents</option>
                <option value="archive">Archives</option>
                <option value="file">Other</option>
              </select>
              
              <select 
                className="sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="name">Name (A-Z)</option>
              </select>
            </div>

            <div className="view-toggle">
              <button 
                className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Grid view"
              >
                <i className="fa-solid fa-table-cells"></i>
              </button>
              <button 
                className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewMode('list')}
                title="List view"
              >
                <i className="fa-solid fa-list"></i>
              </button>
            </div>
            
            {userPermission === 2 && (
              <div className="selection-controls">
                {!isSelectionMode ? (
                  <button 
                  className="selection-btn"
                  onClick={() => setIsSelectionMode(true)}
                  title="Select multiple files"
                >
                  <i className="fa-solid fa-check-square"></i>
                  <span>Select</span>
                </button>
              ) : (
                <>
                  <button 
                    className="selection-btn"
                    onClick={() => selectAllFiles(filteredData)}
                    title="Select all"
                  >
                    <i className="fa-solid fa-check-double"></i>
                    <span>All</span>
                  </button>
                  <button 
                    className="selection-btn cancel-btn"
                    onClick={clearSelection}
                    title="Cancel selection"
                  >
                    <i className="fa-solid fa-xmark"></i>
                    <span>Cancel</span>
                  </button>
                  <button 
                    className="selection-btn delete-selected-btn"
                    onClick={deleteSelectedFiles}
                    disabled={selectedFiles.size === 0}
                    title={`Delete ${selectedFiles.size} file(s)`}
                  >
                    <i className="fa-solid fa-trash"></i>
                    <span>Delete ({selectedFiles.size})</span>
                  </button>
                </>
              )}
              </div>
            )}
          </>
        )}
      </div>

      {loading && (
        <div className="loading-state">
          <div className="skeleton-grid">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="skeleton-card">
                <div className="skeleton-image"></div>
                <div className="skeleton-text"></div>
                <div className="skeleton-text short"></div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && showData && filteredData.length === 0 && data.length > 0 && (
        <div className="empty-state">
          <i className="fa-solid fa-search empty-icon"></i>
          <h3>No results found</h3>
          <p>Try adjusting your filter</p>
          <button className="reset-btn" onClick={() => { setFilterType("all"); }}>
            Clear filter
          </button>
        </div>
      )}

      {!loading && showData && data.length === 0 && (
        <div className="empty-state">
          <i className="fa-solid fa-cloud-arrow-up empty-icon"></i>
          <h3>No files uploaded yet</h3>
          <p>Upload your first file to get started</p>
        </div>
      )}

      {!loading && showData && filteredData.length > 0 && (
        <div className="files-container">
          <div className={`files-wrapper ${viewMode}-view`}>
            {viewMode === 'list' && (
              <div className="file-list-header">
                <span>Name</span>
                <span></span>
              </div>
            )}
            {filteredData.map((fileData, index) => renderFileCard(fileData, index))}
          </div>
        </div>
      )}

      {previewModal.open && previewModal.file && (
        <div className="preview-modal-backdrop" onClick={() => setPreviewModal({ open: false, file: null, index: 0 })}>
          <div className="preview-modal" onClick={(e) => e.stopPropagation()}>
            <button 
              className="preview-close" 
              onClick={() => setPreviewModal({ open: false, file: null, index: 0 })}
              title="Close (Esc)"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
            
            {filteredData.length > 1 && (
              <>
                <button 
                  className="preview-nav prev" 
                  onClick={() => navigatePreview("prev")}
                  title="Previous (←)"
                >
                  <i className="fa-solid fa-chevron-left"></i>
                </button>
                <button 
                  className="preview-nav next" 
                  onClick={() => navigatePreview("next")}
                  title="Next (→)"
                >
                  <i className="fa-solid fa-chevron-right"></i>
                </button>
              </>
            )}
            
            <div className="preview-content">
              {previewModal.file.fileType === 'image' ? (
                <img src={previewModal.file.url} alt="Preview" />
              ) : previewModal.file.fileType === 'video' ? (
                <video controls autoPlay crossOrigin="anonymous">
                  <source src={previewModal.file.url} />
                </video>
              ) : previewModal.file.fileType === 'pdf' ? (
                <iframe 
                  src={previewModal.file.url} 
                  style={{
                    width: '100%',
                    height: '100%',
                    border: 'none',
                    borderRadius: '8px'
                  }}
                />
              ) : null}
            </div>
            
            <div className="preview-info">
              <div className="preview-details-column">
                <div className="preview-filename">{previewModal.file.displayName}</div>
                <div className="preview-metadata">
                  <span className="preview-meta-item">
                    <i className="fa-solid fa-file"></i>
                    {previewModal.file.fileType?.toUpperCase() || 'FILE'}
                  </span>
                  {previewModal.file.fileSize && (
                    <span className="preview-meta-item">
                      <i className="fa-solid fa-database"></i>
                      {formatFileSize(previewModal.file.fileSize)}
                    </span>
                  )}
                  {previewModal.file.timestamp && (
                    <span className="preview-meta-item">
                      <i className="fa-solid fa-clock"></i>
                      {formatDate(previewModal.file.timestamp)}
                    </span>
                  )}
                  <span className="preview-meta-item" title={previewModal.file.cid}>
                    <i className="fa-solid fa-hashtag"></i>
                    IPFS
                  </span>
                </div>
              </div>
              <div className="preview-actions">
                <a href={previewModal.file.url} target="_blank" rel="noreferrer" className="preview-action-btn">
                  <i className="fa-solid fa-external-link"></i> Open
                </a>
                <a href={previewModal.file.url} download className="preview-action-btn">
                  <i className="fa-solid fa-download"></i> Download
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmDialog.open && (
        <div className="confirm-backdrop" onClick={!isDeleting ? closeConfirm : undefined}>
          <div className="confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">Confirm delete</div>
            <div className="confirm-message">{confirmDialog.message}</div>
            {isDeleting ? (
              <div className="confirm-deleting">
                <i className="fa-solid fa-spinner fa-spin" style={{fontSize: '2rem', color: 'var(--accent)'}}></i>
                <p style={{marginTop: '12px', color: 'var(--muted)'}}>Awaiting confirmation...</p>
              </div>
            ) : (
              <div className="confirm-actions">
                <button className="confirm-btn ghost" onClick={closeConfirm}>Cancel</button>
                <button
                  className="confirm-btn danger"
                  onClick={async () => {
                    if (confirmDialog.onConfirm) {
                      await confirmDialog.onConfirm();
                    }
                    closeConfirm();
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
});

Display.displayName = 'Display';

Display.propTypes = {
  contract: PropTypes.shape({
    display: PropTypes.func,
    deleteUrl: PropTypes.func,
    deleteUrlShared: PropTypes.func,
    deleteMultiple: PropTypes.func,
    deleteMultipleShared: PropTypes.func,
  }),
  account: PropTypes.string,
};

export default Display;

