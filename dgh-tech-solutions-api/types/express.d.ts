export {};

declare module 'express-serve-static-core' {
  interface Request {
    admin?: import('../models/AdminUser').IAdminUserDocument;
    user?: import('../models/User').IUserDocument;
  }
}
