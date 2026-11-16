import express from "express";

const app = express();

app.use(express.json());



app.get('/',(req,res)=>{
    return res.status(200).json({
        success:true,
        message:"Connected to server"
    })
})

export default app;