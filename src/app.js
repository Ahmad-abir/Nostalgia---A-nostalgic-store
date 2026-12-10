import express from "express";
import { checkDatabaseConnection } from "./db/pool.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { requestLogger } from "./middleware/requestLogger.js";
import authRoutes from '../src/routes/auth.routes.js'
import userRoutes from './routes/user.routes.js';
import productRoutes from './routes/product.routes.js';
import cartRoutes from './routes/cart.routes.js';
import orderRoute from './routes/order.routes.js';
import productMediaRoutes from './routes/ProductMedia.routes.js';
const app = express();


app.use(requestLogger);
app.use(express.json());


app.get('/health' , async (req,res,next)=>{
    try{
        await checkDatabaseConnection();
        res.status(200).json({status: "ok" , database:"connected"})
    }
    catch(e){
        next(e)
    }
})
app.get('/',(req,res)=>{
    return res.status(200).json({
        success:true,
        message:"Connected to server"
    })
})

app.use('/api/auth/',authRoutes);
app.use('/api/users',userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders' , orderRoute);
app.use('/:productId/media', productMediaRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;