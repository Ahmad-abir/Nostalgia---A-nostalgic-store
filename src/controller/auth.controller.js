import { AppError } from '../middleware/errorHandler.js';
import { createUser, findUserByEmail } from '../models/user.model.js';
import { hashPassword, signAccessToken, verifyPassword } from '../utils/auth.js';


const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegisterInput(body){
    const email = typeof body.email === 'string'? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === 'string' ? body.password : '';
    const rawName = typeof body.full_name === 'string' ? body.full_name : body.fullName;
    const fullName = typeof rawName === 'string' ? rawName.trim() : ''; 

    const errors =[];
    if(!email || !EMAIL_REGEX.test(email)){
        errors.push('A valid email address is required');
    }
    if(!password || password.length < 8){
        errors.push('Password must be at least 8 characters long');
    }
    if (!fullName) {
        errors.push('Full name is required');
    }

    if (errors.length > 0) {
        throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors);
    }

    return {email,password,fullName};
}

function validateLoginInput(body) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const errors = [];
    if (!email) {
        errors.push('Email is required');
    }
    if (!password) {
        errors.push('Password is required');
    }

    if (errors.length > 0) {
        throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors);
    }

    return { email, password };
}

export async function register(req,res,next) {
    try{
        const {email,password,fullName} = validateRegisterInput(req.body || {});

        const existingUser = await findUserByEmail(email);
        if(existingUser){
            throw new AppError('An account with this email already exists', 409, 'EMAIL_IN_USE');
        }

        const passHash = await hashPassword(password);
        const user = await createUser({email,fullName,passHash});
        const token = signAccessToken(user);

        res.status(201).json({
            message: 'Registration successful',
            token,
            user,
        });
    }catch(err){
        next(err);
    }   
}

export async function login(req,res,next) {
    try{
        const {email,password} = validateLoginInput(req.body || {});

        const user = await findUserByEmail(email);
        if (!user) {
            throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
        }

        const isPasswordValid = await verifyPassword(password, user.password_hash);
        if (!isPasswordValid) {
            throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
        }

        if (user.status !== 'active') {
            throw new AppError('User account is not active', 403, 'ACCOUNT_INACTIVE');
        }

        const token = signAccessToken(user);
        const {password_hash: _omitted , ...safeUser} = user;

        res.status(200).json({
            message: 'Login successful',
            token,
            user: safeUser,
        });
    }catch(err){
        next(err);
    }
}

export async function getMe(req, res, next) {
    try {
        res.status(200).json({
            user: req.user,
        });
    } catch (err) {
        next(err);
    }
}