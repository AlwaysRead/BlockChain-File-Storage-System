import React, { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useToast } from "./ToastProvider";

const Modal = ({ contract }) => {
  const toast = useToast();
  const [isSharing, setIsSharing] = useState(false);
  const [isDisallowing, setIsDisallowing] = useState(false);
  const [permissionLevel, setPermissionLevel] = useState(1); // 1 = READ_ONLY, 2 = READ_DELETE
  
  const sharing = async () => {
    const address = document.querySelector(".address").value;
    if (!address) {
      toast.showError("Please enter an address");
      return;
    }
    try {
      setIsSharing(true);
      const tx = await contract.allow(address, permissionLevel);
      await tx.wait();
      const permText = permissionLevel === 1 ? "view only" : "view & manage";
      toast.showSuccess(`Access granted successfully (${permText})`);
      document.querySelector(".address").value = "";
      setPermissionLevel(1);
    } catch (e) {
      console.error("Share error:", e);
      if (e.code === 'ACTION_REJECTED' || e.code === 4001) {
        toast.showInfo("Transaction cancelled");
      } else {
        toast.showError("Error granting access: " + (e.message || "Unknown error"));
      }
    } finally {
      setIsSharing(false);
    }
  };
  const removeallow = async () => {
    const address = document.querySelector(".address").value;
    if (!address) {
      toast.showError("Please enter an address");
      return;
    }
    try {
      setIsDisallowing(true);
      const tx = await contract.disallow(address);
      await tx.wait();
      toast.showSuccess("Access removed successfully");
      document.querySelector(".address").value = "";
    } catch (e) {
      console.error("Disallow error:", e);
      if (e.code === 'ACTION_REJECTED' || e.code === 4001) {
        toast.showInfo("Transaction cancelled");
      } else {
        toast.showError("Error removing access: " + (e.message || "Unknown error"));
      }
    } finally {
      setIsDisallowing(false);
    }
  };
  useEffect(() => {
    const accessList = async () => {
      const addressList = await contract.shareAccess();
      let select = document.querySelector("#selectNumber");
      const options = addressList;

      for (let i = 0; i < options.length; i++) {
        let opt = options[i];
        let e1 = document.createElement("option");
        e1.textContent = opt;
        e1.value = opt;
        select.appendChild(e1);
      }
    };
    contract && accessList();
  }, [contract]);
  return (
    <>
      <div className="modalBackground">
        <div className="modalContainer">
          <div id="myForm" className="myform">
            <input
              type="text"
              className="address"
              placeholder="Enter Address"
              disabled={isSharing || isDisallowing}
            ></input>

            {!isSharing && !isDisallowing && (
              <div className="permission-selector">
                <label className="permission-label">Permission Level:</label>
                <div className="permission-options">
                  <label className={`permission-option ${permissionLevel === 1 ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="permission"
                      value={1}
                      checked={permissionLevel === 1}
                      onChange={(e) => setPermissionLevel(Number(e.target.value))}
                    />
                    <span className="option-content">
                      <i className="fa-solid fa-eye"></i>
                      <span>View Only</span>
                    </span>
                  </label>
                  <label className={`permission-option ${permissionLevel === 2 ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="permission"
                      value={2}
                      checked={permissionLevel === 2}
                      onChange={(e) => setPermissionLevel(Number(e.target.value))}
                    />
                    <span className="option-content">
                      <i className="fa-solid fa-pen-to-square"></i>
                      <span>View & Manage</span>
                    </span>
                  </label>
                </div>
              </div>
            )}

            {(isSharing || isDisallowing) ? (
              <div className="share-loading">
                <i className="fa-solid fa-spinner fa-spin" style={{fontSize: '2rem', color: 'var(--accent)'}}></i>
                <p style={{marginTop: '12px', color: 'var(--muted)'}}>Awaiting confirmation...</p>
              </div>
            ) : (
              <div className="footer">
                <button onClick={() => sharing()} className="share-btn">Share</button>
                <button onClick={() => removeallow()} className="disallow-btn">Disallow</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

Modal.propTypes = {
  contract: PropTypes.shape({
    allow: PropTypes.any, 
    disallow: PropTypes.any, 
    shareAccess: PropTypes.any, 
  }),
};

export default Modal;
