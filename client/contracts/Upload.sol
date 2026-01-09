// SPDX-License-Identifier: GPL-3.0

pragma solidity >=0.7.0 <0.9.0;

contract Upload {
  
  enum Permission { NONE, READ_ONLY, READ_DELETE }
  
  struct Access{
     address user; 
     bool access; //true or false
     Permission permission;
  }
  mapping(address=>string[]) value;
  mapping(address=>mapping(address=>Permission)) ownership;
  mapping(address=>Access[]) accessList;
  mapping(address=>mapping(address=>bool)) previousData;

  function _sortDesc(uint[] memory indices) internal pure {
      for (uint i = 0; i < indices.length; i++) {
          for (uint j = i + 1; j < indices.length; j++) {
              if (indices[i] < indices[j]) {
                  uint temp = indices[i];
                  indices[i] = indices[j];
                  indices[j] = temp;
              }
          }
      }
  }

  function _deleteAt(string[] storage arr, uint index) internal {
      require(index < arr.length, "Invalid index");
      for (uint i = index; i < arr.length - 1; i++) {
          arr[i] = arr[i + 1];
      }
      arr.pop();
  }

  function _deleteSorted(string[] storage arr, uint[] memory indices) internal {
      require(indices.length > 0, "No indices provided");
      // assumes indices are sorted in descending order
      for (uint i = 0; i < indices.length; i++) {
          require(indices[i] < arr.length, "Invalid index");
          for (uint j = indices[i]; j < arr.length - 1; j++) {
              arr[j] = arr[j + 1];
          }
          arr.pop();
      }
  }

  function add(address _user,string memory url) external {
      require(_user == msg.sender, "Can only add to your own list");
      value[_user].push(url);
  }

  function addMultiple(address _user, string[] memory urls) external {
      require(_user == msg.sender, "Can only add to your own list");
      for(uint i = 0; i < urls.length; i++) {
          value[_user].push(urls[i]);
      }
  }

  function allow(address user, uint8 permissionLevel) external {//def
      require(permissionLevel == 1 || permissionLevel == 2, "Invalid permission level");
      Permission perm = permissionLevel == 1 ? Permission.READ_ONLY : Permission.READ_DELETE;
      ownership[msg.sender][user]=perm; 
      if(previousData[msg.sender][user]){
         for(uint i=0;i<accessList[msg.sender].length;i++){
             if(accessList[msg.sender][i].user==user){
                  accessList[msg.sender][i].access=true;
                  accessList[msg.sender][i].permission=perm; 
             }
         }
      }else{
          accessList[msg.sender].push(Access(user,true,perm));  
          previousData[msg.sender][user]=true;  
      }
    
  }
  function disallow(address user) public{
      ownership[msg.sender][user]=Permission.NONE;
      for(uint i=0;i<accessList[msg.sender].length;i++){
          if(accessList[msg.sender][i].user==user){ 
              accessList[msg.sender][i].access=false;
              accessList[msg.sender][i].permission=Permission.NONE;  
          }
      }
  }

  function display(address _user) external view returns(string[] memory){
      require(_user==msg.sender || ownership[_user][msg.sender] != Permission.NONE,"You don't have access");
      return value[_user];
  }

  function shareAccess() public view returns(Access[] memory){
      return accessList[msg.sender];
  }
  function deleteUrl(uint index) external {
    _deleteAt(value[msg.sender], index);
  }

  function deleteUrlShared(address _owner, uint index) external {
    require(ownership[_owner][msg.sender] == Permission.READ_DELETE, "You don't have delete permission");
    _deleteAt(value[_owner], index);
  }

  function deleteMultiple(uint[] memory indices) external {
    _sortDesc(indices);
    _deleteSorted(value[msg.sender], indices);
  }

  function deleteMultipleShared(address _owner, uint[] memory indices) external {
    require(ownership[_owner][msg.sender] == Permission.READ_DELETE, "You don't have delete permission");
    _sortDesc(indices);
    _deleteSorted(value[_owner], indices);
  }

  function getPermission(address _owner, address _user) external view returns(Permission) {
    return ownership[_owner][_user];
  }
}
